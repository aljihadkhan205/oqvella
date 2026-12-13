import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Link2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { adminFetch } from '../../lib/adminApi.ts';
import type { ProductItem, ProductSpecification } from '../../types/store.ts';

interface ProductEditorModalProps {
  product: ProductItem | null;
  onClose: () => void;
  onSaved: () => void;
}

interface AliExpressFetchResponse {
  mode: 'api' | 'manual';
  reason?: string;
  note?: string;
  extractedProductId?: string | null;
  resolvedUrl?: string;
  suggestedAffiliateUrl?: string;
  draft?: {
    aliexpressProductId: string;
    sourceUrl: string;
    title: string;
    images: string[];
    videoUrl: string;
    price: string;
    originalPrice: string | null;
    discountPercent: number | null;
    currency: string;
    rating: string | null;
    orderCount: number | null;
    affiliateUrl: string;
    affiliateLinkWarning?: string;
  };
}

interface VariantDraftRow {
  name: string;
  optionsText: string;
}

function getAffiliateUrlWarning(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isAliDomain =
    host === 'aliexpress.com' ||
    host.endsWith('.aliexpress.com') ||
    host === 'aliexpress.us' ||
    host.endsWith('.aliexpress.us') ||
    host === 'aliexpress.ru' ||
    host.endsWith('.aliexpress.ru');

  if (!isAliDomain) {
    return 'Warning: This URL is not on an AliExpress domain.';
  }

  const isShortTrack = host === 's.click.aliexpress.com' || host === 'a.aliexpress.com';
  const hasAffParam =
    parsed.searchParams.has('aff_fcid') ||
    parsed.searchParams.has('aff_fsk') ||
    parsed.searchParams.has('aff_short_key') ||
    parsed.searchParams.has('aff_platform') ||
    parsed.searchParams.has('sk') ||
    parsed.pathname.startsWith('/e/');

  if (isShortTrack || hasAffParam) {
    return null;
  }

  if (
    parsed.pathname.includes('/item/') ||
    parsed.pathname.includes('/i/') ||
    parsed.pathname.includes('/w/') ||
    parsed.pathname.includes('/wholesale')
  ) {
    return 'Warning: This appears to be a normal AliExpress product or search link, not a trackable affiliate link (such as https://s.click.aliexpress.com/e/...), so clicks may not earn commission.';
  }

  return 'Warning: No affiliate tracking parameters were detected in this AliExpress link. Verify that it is a valid promotion link before saving.';
}

export function ProductEditorModal({
  product,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const isEditing = Boolean(product);

  const [importUrl, setImportUrl] = useState(product?.sourceUrl || '');
  const [fetching, setFetching] = useState(false);
  const [importBanner, setImportBanner] = useState<{
    type: 'info' | 'warn' | 'err';
    text: string;
  } | null>(null);

  const [aliexpressProductId, setAliexpressProductId] = useState(
    product?.aliexpressProductId || '',
  );
  const [sourceUrl, setSourceUrl] = useState(product?.sourceUrl || '');
  const [title, setTitle] = useState(product?.title || '');
  const [slug, setSlug] = useState(product?.slug || '');
  const [price, setPrice] = useState(product?.price || '0.00');
  const [originalPrice, setOriginalPrice] = useState(product?.originalPrice || '');
  const [discountPercent, setDiscountPercent] = useState(
    product?.discountPercent ? String(product.discountPercent) : '',
  );
  const [currency, setCurrency] = useState(product?.currency || 'USD');
  const [rating, setRating] = useState(product?.rating || '');
  const [orderCount, setOrderCount] = useState(
    product?.orderCount !== null && product?.orderCount !== undefined
      ? String(product.orderCount)
      : '',
  );
  const [affiliateUrl, setAffiliateUrl] = useState(product?.affiliateUrl || '');
  const [confirmUnsafeAffiliateUrl, setConfirmUnsafeAffiliateUrl] = useState(false);

  const [videoUrl, setVideoUrl] = useState(product?.videoUrl || '');
  const [description, setDescription] = useState(product?.description || '');
  const [images, setImages] = useState<string[]>(
    product?.images?.map((i) => i.url) || [],
  );
  const [newImageUrl, setNewImageUrl] = useState('');
  const [specifications, setSpecifications] = useState<ProductSpecification[]>(
    product?.specifications || [],
  );
  const [variantRows, setVariantRows] = useState<VariantDraftRow[]>(
    (product?.variants || []).map((v) => ({
      name: v.name,
      optionsText: v.options.join(', '),
    })),
  );
  const [status, setStatus] = useState<'draft' | 'published'>(
    product?.status || 'draft',
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(product?.isFeatured));
  const [isAvailable, setIsAvailable] = useState(product ? product.isAvailable : true);
  const [lockedFields, setLockedFields] = useState<string[]>(product?.lockedFields || []);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const affiliateUrlWarning = useMemo(
    () => getAffiliateUrlWarning(affiliateUrl),
    [affiliateUrl],
  );

  const lockField = (field: string) => {
    setLockedFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
  };

  const toggleLock = (field: string) => {
    setLockedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
    );
  };

  const handleFetchAliExpress = async () => {
    if (!importUrl.trim()) {
      setImportBanner({ type: 'err', text: 'Paste an AliExpress product link first.' });
      return;
    }

    setFetching(true);
    setImportBanner(null);

    try {
      const resp = await adminFetch('/api/admin/aliexpress/fetch', {
        method: 'POST',
        body: JSON.stringify({ url: importUrl.trim() }),
      });
      const data = (await resp.json()) as AliExpressFetchResponse & { error?: string };

      if (!resp.ok) {
        setImportBanner({ type: 'err', text: data.error || 'Could not resolve that link.' });
        return;
      }

      if (data.mode === 'manual') {
        if (data.extractedProductId) setAliexpressProductId(data.extractedProductId);
        if (data.resolvedUrl) setSourceUrl(data.resolvedUrl);
        if (data.suggestedAffiliateUrl) {
          setAffiliateUrl(data.suggestedAffiliateUrl);
          setConfirmUnsafeAffiliateUrl(false);
        }
        setImportBanner({
          type: 'warn',
          text:
            data.reason ||
            'API is not set up yet, please fill in the details by hand.',
        });
        return;
      }

      if (data.draft) {
        const d = data.draft;
        setAliexpressProductId(d.aliexpressProductId);
        setSourceUrl(d.sourceUrl);
        setTitle(d.title);
        setImages(d.images);
        setVideoUrl(d.videoUrl);
        setPrice(d.price);
        setOriginalPrice(d.originalPrice || '');
        setDiscountPercent(d.discountPercent ? String(d.discountPercent) : '');
        setCurrency(d.currency || 'USD');
        setRating(d.rating || '');
        setOrderCount(d.orderCount !== null ? String(d.orderCount) : '');
        if (d.affiliateUrl) {
          setAffiliateUrl(d.affiliateUrl);
          setConfirmUnsafeAffiliateUrl(false);
        } else if (data.suggestedAffiliateUrl) {
          setAffiliateUrl(data.suggestedAffiliateUrl);
          setConfirmUnsafeAffiliateUrl(false);
        }
        setIsAvailable(true);

        setImportBanner({
          type: d.affiliateUrl ? 'info' : 'warn',
          text:
            data.note ||
            (d.affiliateUrl
              ? 'Imported from AliExpress API. Review all fields and write your description/specifications before saving.'
              : 'Product details imported, but affiliate link generation did not succeed. Paste your s.click.aliexpress.com affiliate link below.'),
        });
      }
    } catch (err) {
      setImportBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Fetch failed.',
      });
    } finally {
      setFetching(false);
    }
  };

  const addImage = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    setImages((prev) => [...prev, trimmed]);
    setNewImageUrl('');
    lockField('images');
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const temp = copy[idx]!;
      copy[idx] = copy[nextIdx]!;
      copy[nextIdx] = temp;
      return copy;
    });
    lockField('images');
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
    lockField('images');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (affiliateUrlWarning && !confirmUnsafeAffiliateUrl) {
      setErrorMsg(
        'Please review the Affiliate Destination URL warning and check the confirmation box below before saving.',
      );
      return;
    }

    setSaving(true);

    try {
      const parsedVariants = variantRows
        .map((row) => ({
          name: row.name.trim(),
          options: row.optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }))
        .filter((v) => v.name && v.options.length > 0);

      const payload = {
        aliexpressProductId: aliexpressProductId || null,
        sourceUrl,
        title,
        slug,
        price,
        originalPrice: originalPrice.trim() || null,
        discountPercent: discountPercent.trim() ? Number.parseInt(discountPercent, 10) : null,
        currency,
        rating: rating.trim() || null,
        orderCount: orderCount.trim() ? Number.parseInt(orderCount, 10) : null,
        affiliateUrl,
        videoUrl,
        description,
        images,
        specifications,
        variants: parsedVariants,
        status,
        isFeatured,
        isAvailable,
        lockedFields,
      };

      const endpoint = isEditing
        ? `/api/admin/products/${product!.id}`
        : '/api/admin/products';
      const resp = await adminFetch(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Could not save product.');
        return;
      }
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const LockToggle = ({ field }: { field: string }) => {
    const locked = lockedFields.includes(field);
    return (
      <button
        type="button"
        onClick={() => toggleLock(field)}
        title={
          locked
            ? 'Locked: daily refresh will not overwrite this field'
            : 'Unlocked: daily refresh may update this field'
        }
        className={`inline-flex items-center gap-1 text-xs ${
          locked ? 'text-[#AE8220] font-bold' : 'text-[#5C5549] hover:text-[#2B2721]'
        }`}
      >
        {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        <span>{locked ? 'Locked' : 'Auto'}</span>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 overflow-y-auto p-4 sm:p-8 flex items-start justify-center">
      <div className="w-full max-w-4xl bg-[#FBF7EF] border border-[#AE8220]/30 rounded-[24px] shadow-2xl overflow-hidden my-4">
        <div className="px-6 py-4 bg-white border-b border-[#AE8220]/20 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#AE8220] font-bold">
              {isEditing ? 'Edit Product' : 'AliExpress Import & New Product'}
            </p>
            <h2 className="text-2xl font-bold text-[#2B2721]">
              {isEditing ? product!.title : 'Import or Add Curated Object'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 text-[#5C5549] hover:text-[#2B2721]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          {/* AliExpress Link Importer */}
          <div className="p-5 bg-white border border-[#AE8220]/25 rounded-[16px] space-y-3">
            <div className="flex items-center gap-2 text-xs text-[#AE8220] font-bold">
              <Sparkles className="w-4 h-4" />
              <span>AliExpress Auto-Import (Desktop, mobile, regional & short links)</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 flex items-center">
                <Link2 className="w-4 h-4 text-[#AE8220] absolute left-3 pointer-events-none" />
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://www.aliexpress.com/item/100500... or https://s.click.aliexpress.com/e/..."
                  className="w-full pl-9 pr-3 py-2.5 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721] placeholder:text-[#5C5549] focus:outline-none focus:border-[#AE8220]"
                />
              </div>
              <button
                type="button"
                disabled={fetching}
                onClick={handleFetchAliExpress}
                className="px-5 py-2.5 bg-[#AE8220] text-[#FBF7EF] text-xs font-bold rounded-[8px] hover:bg-[#966E18] disabled:opacity-60 whitespace-nowrap"
              >
                {fetching ? 'Fetching...' : 'Fetch Details'}
              </button>
            </div>

            {importBanner && (
              <div
                className={`flex items-start gap-2.5 p-3 rounded-[8px] text-xs border ${
                  importBanner.type === 'err'
                    ? 'bg-[#FDF1ED] border-red-300 text-[#9E3A24]'
                    : 'bg-[#FBF7EF] border-[#AE8220]/30 text-[#2B2721]'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-[#AE8220] shrink-0 mt-0.5" />
                <span>{importBanner.text}</span>
              </div>
            )}
          </div>

          {/* Core Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#2B2721]">Product Title *</label>
                <LockToggle field="title" />
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  lockField('title');
                }}
                className="w-full px-3.5 py-2.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                URL Slug (auto-generated if blank)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="solid-brass-fountain-pen"
                className="w-full px-3.5 py-2.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
              />
            </div>
          </div>

          {/* Pricing & API Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#2B2721]">Sale Price *</label>
                <LockToggle field="price" />
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  lockField('price');
                }}
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm tabular-nums text-[#2B2721]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#2B2721]">Original Price</label>
                <LockToggle field="originalPrice" />
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                value={originalPrice}
                onChange={(e) => {
                  setOriginalPrice(e.target.value);
                  lockField('originalPrice');
                }}
                placeholder="Optional"
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm tabular-nums text-[#2B2721]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#2B2721]">Discount %</label>
                <LockToggle field="discountPercent" />
              </div>
              <input
                type="number"
                min="0"
                max="99"
                value={discountPercent}
                onChange={(e) => {
                  setDiscountPercent(e.target.value);
                  lockField('discountPercent');
                }}
                placeholder="Auto"
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm tabular-nums text-[#2B2721]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">Currency</label>
              <input
                type="text"
                maxLength={6}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm tabular-nums text-[#2B2721]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">Rating (optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="Leave blank if none"
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">Orders (optional)</label>
              <input
                type="number"
                min="0"
                value={orderCount}
                onChange={(e) => setOrderCount(e.target.value)}
                placeholder="Leave blank if none"
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721]"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                AliExpress Product ID (for daily sync)
              </label>
              <input
                type="text"
                value={aliexpressProductId}
                onChange={(e) => setAliexpressProductId(e.target.value)}
                placeholder="e.g. 1005006821..."
                className="w-full px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721]"
              />
            </div>
          </div>

          {/* Affiliate URL & Video */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#2B2721]">
                  Affiliate Destination URL *
                </label>
                <LockToggle field="affiliateUrl" />
              </div>
              <input
                type="url"
                required
                value={affiliateUrl}
                onChange={(e) => {
                  setAffiliateUrl(e.target.value);
                  setConfirmUnsafeAffiliateUrl(false);
                  lockField('affiliateUrl');
                }}
                placeholder="https://s.click.aliexpress.com/e/..."
                className={`w-full px-3.5 py-2.5 bg-white border rounded-[8px] text-xs text-[#2B2721] ${
                  affiliateUrlWarning ? 'border-amber-500' : 'border-[#AE8220]/25'
                }`}
              />

              {affiliateUrlWarning && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-[8px] text-xs text-amber-950 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{affiliateUrlWarning}</span>
                  </div>
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmUnsafeAffiliateUrl}
                      onChange={(e) => setConfirmUnsafeAffiliateUrl(e.target.checked)}
                      className="accent-[#AE8220]"
                    />
                    <span>I understand — keep this URL anyway</span>
                  </label>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Product Video URL (optional)
              </label>
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
          </div>

          {/* Images Manager */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#2B2721]">
                Product Gallery Images (first image is primary)
              </label>
              <LockToggle field="images" />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="Paste image URL (https://...)"
                className="flex-1 px-3.5 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
              <button
                type="button"
                onClick={addImage}
                className="px-4 py-2 bg-white border border-[#AE8220] text-xs font-bold text-[#AE8220] rounded-[8px] hover:bg-[#AE8220] hover:text-[#FBF7EF] transition-colors"
              >
                Add Image
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="bg-white border border-[#AE8220]/20 rounded-[12px] overflow-hidden"
                  >
                    <div className="aspect-[4/3] bg-[#F4EDE0]">
                      <img
                        src={url}
                        alt={`Gallery item ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-2 py-1.5 flex items-center justify-between text-xs text-[#5C5549]">
                      <span>{idx === 0 ? 'Primary' : `#${idx + 1}`}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 hover:text-[#2B2721] disabled:opacity-30"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          className="p-1 hover:text-[#2B2721] disabled:opacity-30"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="p-1 text-red-700 hover:text-red-900"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#2B2721]">
                Description (API does not supply long copy — write your own notes)
              </label>
              <LockToggle field="description" />
            </div>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                lockField('description');
              }}
              placeholder="Describe craftsmanship, materials, and desk pairing..."
              className="w-full px-3.5 py-2.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721]"
            />
          </div>

          {/* Specifications & Variants */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#2B2721]">
                  Specifications (manual)
                </label>
                <button
                  type="button"
                  onClick={() => setSpecifications((prev) => [...prev, { label: '', value: '' }])}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#AE8220] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
              {specifications.map((spec, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Material"
                    value={spec.label}
                    onChange={(e) => {
                      const next = [...specifications];
                      next[idx] = { ...next[idx]!, label: e.target.value };
                      setSpecifications(next);
                    }}
                    className="w-1/2 px-2.5 py-1.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                  />
                  <input
                    type="text"
                    placeholder="Solid Brass"
                    value={spec.value}
                    onChange={(e) => {
                      const next = [...specifications];
                      next[idx] = { ...next[idx]!, value: e.target.value };
                      setSpecifications(next);
                    }}
                    className="w-1/2 px-2.5 py-1.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSpecifications((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1 text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#2B2721]">Informational Variants</label>
                <button
                  type="button"
                  onClick={() => setVariantRows((prev) => [...prev, { name: '', optionsText: '' }])}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#AE8220] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Group
                </button>
              </div>
              {variantRows.map((v, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Finish"
                    value={v.name}
                    onChange={(e) => {
                      const next = [...variantRows];
                      next[idx] = { ...next[idx]!, name: e.target.value };
                      setVariantRows(next);
                    }}
                    className="w-1/3 px-2.5 py-1.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                  />
                  <input
                    type="text"
                    placeholder="Solid Gold, Matte Bronze (comma separated)"
                    value={v.optionsText}
                    onChange={(e) => {
                      const next = [...variantRows];
                      next[idx] = { ...next[idx]!, optionsText: e.target.value };
                      setVariantRows(next);
                    }}
                    className="w-2/3 px-2.5 py-1.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                  />
                  <button
                    type="button"
                    onClick={() => setVariantRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Publication Controls */}
          <div className="pt-4 border-t border-[#AE8220]/20 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-[#2B2721]">Status:</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                  className="px-3 py-1.5 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                >
                  <option value="draft">Draft (Hidden)</option>
                  <option value="published">Published (Live)</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#2B2721] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-[#AE8220]"
                />
                <span>Featured on Home</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#2B2721] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="accent-[#AE8220]"
                />
                <span>Available</span>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-xs font-bold border border-[#AE8220]/30 text-[#5C5549] rounded-[8px] hover:text-[#2B2721]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 text-xs font-bold bg-[#AE8220] text-[#FBF7EF] rounded-[8px] hover:bg-[#966E18] disabled:opacity-60"
              >
                {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Product'}
              </button>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-700 font-bold">{errorMsg}</p>}
        </form>
      </div>
    </div>
  );
}
