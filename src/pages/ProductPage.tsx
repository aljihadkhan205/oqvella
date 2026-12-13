import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Film, Maximize2, X } from 'lucide-react';
import type { ProductItem, StoreSettings } from '../types/store.ts';
import { EditorialImage } from '../components/EditorialImage.tsx';
import { ProductCard, formatMoney } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';

interface ProductPageProps {
  settings: StoreSettings | null;
}

export function ProductPage({ settings }: ProductPageProps) {
  const { slug } = useParams();
  const [product, setProduct] = useState<ProductItem | null>(null);
  const [related, setRelated] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [lensPos, setLensPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setActiveMediaIndex(0);
    setShowVideo(false);

    fetch(`/api/storefront/products/${encodeURIComponent(slug || '')}`)
      .then(async (r) => {
        if (r.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!r.ok) throw new Error('Failed to load product');
        return r.json() as Promise<{ product: ProductItem; related: ProductItem[] }>;
      })
      .then((data) => {
        if (!active || !data) return;
        setProduct(data.product);
        setRelated(data.related ?? []);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const siteName = settings?.siteName || 'OQVELLA';

  const productJsonLd = useMemo(() => {
    if (!product) return null;
    const ld: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.description || `${product.title} curated by ${siteName}.`,
      image: product.images.map((i) =>
        i.url.startsWith('http') ? i.url : `${window.location.origin}${i.url}`,
      ),
      offers: {
        '@type': 'Offer',
        price: product.price,
        priceCurrency: product.currency || 'USD',
        availability: product.isAvailable
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        url: `${window.location.origin}/product/${product.slug}`,
      },
    };
    return ld;
  }, [product, siteName]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 aspect-[4/3] bg-white animate-pulse rounded-[24px]" />
        <div className="lg:col-span-5 h-96 bg-white animate-pulse rounded-[24px]" />
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-3xl mx-auto px-5 py-24 text-center space-y-5">
        <SeoHead
          title={`Object Not Found — ${siteName}`}
          description="The requested product could not be found."
        />
        <p className="text-sm font-bold text-[#AE8220]">404</p>
        <h1 className="text-4xl font-bold text-[#AE8220]">Object Not Found</h1>
        <p className="text-sm text-[#2B2721]">
          This curated item is either in draft or no longer listed in the catalog.
        </p>
        <Link
          to="/catalog"
          className="inline-block px-6 py-3 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px]"
        >
          Browse Catalog
        </Link>
      </div>
    );
  }

  const images =
    product.images.length > 0
      ? product.images
      : product.primaryImage
        ? [{ id: 0, productId: product.id, url: product.primaryImage, sortOrder: 0, isPrimary: true }]
        : [];
  const activeImage = images[activeMediaIndex]?.url || product.primaryImage;
  const formattedPrice = formatMoney(product.price, product.currency);
  const formattedOriginal =
    product.originalPrice &&
    Number.parseFloat(product.originalPrice) > Number.parseFloat(product.price)
      ? formatMoney(product.originalPrice, product.currency)
      : null;

  const updatedDate = new Date(product.priceUpdatedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const buyUrl = `/go/${product.slug}`;

  return (
    <div className="pb-24 md:pb-10">
      <SeoHead
        title={`${product.title} — ${siteName}`}
        description={
          product.description?.slice(0, 155) ||
          `Explore ${product.title} curated by ${siteName}.`
        }
        image={activeImage}
        type="product"
        jsonLd={productJsonLd}
      />

      <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-8 sm:pt-10">
        {/* Breadcrumb without categories */}
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-[#5C5549] flex items-center gap-2 mb-6">
          <Link to="/" className="hover:text-[#AE8220]">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link to="/catalog" className="hover:text-[#AE8220]">
            Catalog
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#2B2721] truncate max-w-xs">{product.title}</span>
        </nav>

        {/* Main Split Module */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left: Gallery & Video */}
          <div className="lg:col-span-7 space-y-4">
            <div
              className="relative aspect-[4/3] w-full bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm"
              onMouseMove={(e) => {
                if (showVideo) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setLensPos({
                  x: ((e.clientX - rect.left) / rect.width) * 100,
                  y: ((e.clientY - rect.top) / rect.height) * 100,
                });
              }}
              onMouseLeave={() => setLensPos(null)}
            >
              {showVideo && product.videoUrl ? (
                <video
                  src={product.videoUrl}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <>
                  <EditorialImage
                    src={activeImage}
                    alt={product.title}
                    priority
                    className="w-full h-full object-cover transition-transform duration-200"
                  />
                  {lensPos && activeImage && (
                    <div
                      aria-hidden="true"
                      className="hidden lg:block absolute inset-0 pointer-events-none bg-no-repeat"
                      style={{
                        backgroundImage: `url(${activeImage})`,
                        backgroundPosition: `${lensPos.x}% ${lensPos.y}%`,
                        backgroundSize: '185%',
                      }}
                    />
                  )}
                  {activeImage && (
                    <button
                      type="button"
                      onClick={() => setZoomOpen(true)}
                      aria-label="Open full-size image"
                      className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FBF7EF]/95 border border-[#AE8220]/30 text-xs font-bold text-[#2B2721] rounded-[8px] hover:border-[#AE8220]"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#AE8220]" />
                      <span>Zoom</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {(images.length > 1 || product.videoUrl) && (
              <div className="flex flex-wrap items-center gap-3">
                {images.map((img, idx) => (
                  <button
                    key={`${img.url}-${idx}`}
                    type="button"
                    onClick={() => {
                      setShowVideo(false);
                      setActiveMediaIndex(idx);
                    }}
                    className={`w-20 h-16 rounded-[8px] overflow-hidden border-2 transition-colors ${
                      !showVideo && activeMediaIndex === idx
                        ? 'border-[#AE8220]'
                        : 'border-[#AE8220]/20 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <EditorialImage
                      src={img.url}
                      alt={`${product.title} view ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
                {product.videoUrl && (
                  <button
                    type="button"
                    onClick={() => setShowVideo(true)}
                    className={`w-20 h-16 rounded-[8px] border-2 flex flex-col items-center justify-center gap-1 text-xs transition-colors ${
                      showVideo
                        ? 'border-[#AE8220] bg-[#AE8220]/10 text-[#AE8220]'
                        : 'border-[#AE8220]/20 bg-white text-[#5C5549] hover:text-[#2B2721]'
                    }`}
                  >
                    <Film className="w-4 h-4" />
                    <span>Video</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-5 bg-white border border-[#AE8220]/20 rounded-[24px] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="space-y-3">
              {(product.rating || (product.orderCount !== null && product.orderCount > 0)) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5549]">
                  {product.rating && (
                    <span className="tabular-nums font-bold text-[#2B2721]">
                      {product.rating} / 5 Rating
                    </span>
                  )}
                  {product.rating && product.orderCount !== null && product.orderCount > 0 && (
                    <span aria-hidden="true">·</span>
                  )}
                  {product.orderCount !== null && product.orderCount > 0 && (
                    <span className="tabular-nums">
                      {product.orderCount.toLocaleString()} orders
                    </span>
                  )}
                </div>
              )}

              <h1 className="text-3xl sm:text-4xl leading-[1.15] font-bold text-[#AE8220]">
                {product.title}
              </h1>
            </div>

            {/* Pricing */}
            <div className="pt-3 border-t border-[#AE8220]/15 flex flex-wrap items-baseline gap-3">
              <span className="tabular-nums text-2xl font-bold text-[#2B2721]">
                {formattedPrice}
              </span>
              {formattedOriginal && (
                <span className="tabular-nums text-sm text-[#5C5549] line-through">
                  {formattedOriginal}
                </span>
              )}
              {product.discountPercent && product.discountPercent > 0 && (
                <span className="tabular-nums text-xs font-bold text-[#AE8220]">
                  · Save {product.discountPercent}%
                </span>
              )}
            </div>

            {!product.isAvailable && (
              <p className="text-xs text-[#9E3A24] bg-[#FDF1ED] border border-[#9E3A24]/25 rounded-[8px] px-3.5 py-2.5">
                Merchant availability could not be verified on our latest check. You may still check
                the live listing on AliExpress.
              </p>
            )}

            {/* Variants as Information Only */}
            {product.variants.length > 0 && (
              <div className="space-y-3.5 pt-3 border-t border-[#AE8220]/15">
                <p className="text-xs text-[#5C5549]">
                  Available configurations (selected on AliExpress):
                </p>
                {product.variants.map((group) => (
                  <div key={group.name} className="space-y-1">
                    <p className="text-xs font-bold text-[#2B2721]">{group.name}</p>
                    <p className="text-xs text-[#5C5549] leading-relaxed">
                      {group.options.join('  ·  ')}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Single Primary Buy Now CTA */}
            <div className="pt-2 space-y-3">
              <a
                href={buyUrl}
                target="_blank"
                rel="sponsored nofollow noopener"
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 bg-[#AE8220] text-[#FBF7EF] text-base font-bold rounded-[8px] hover:bg-[#966E18] transition-colors min-h-[48px]"
              >
                <span>Buy Now</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <p className="text-xs text-[#5C5549] leading-relaxed">
                We may earn a commission if you buy through this link, at no extra cost to you.
              </p>
              <p className="text-xs text-[#5C5549] tabular-nums border-t border-[#AE8220]/15 pt-3">
                Price last updated: {updatedDate}. Final price is shown on AliExpress.
              </p>
            </div>
          </div>
        </div>

        {/* Description & Specifications */}
        {(product.description || product.specifications.length > 0) && (
          <div className="mt-14 pt-12 border-t border-[#AE8220]/20 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#AE8220]">Description</h2>
              {product.description ? (
                <div className="text-sm sm:text-base text-[#2B2721] leading-relaxed whitespace-pre-line">
                  {product.description}
                </div>
              ) : (
                <p className="text-sm text-[#5C5549]">
                  Full details are maintained on the merchant listing.
                </p>
              )}
            </div>

            {product.specifications.length > 0 && (
              <div className="lg:col-span-5">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#AE8220] mb-4">
                  Specifications
                </h2>
                <dl className="divide-y divide-[#AE8220]/18 border-y border-[#AE8220]/18">
                  {product.specifications.map((spec, idx) => (
                    <div
                      key={`${spec.label}-${idx}`}
                      className="py-3 flex items-baseline justify-between gap-4 text-sm"
                    >
                      <dt className="text-[#5C5549]">{spec.label}</dt>
                      <dd className="text-[#2B2721] text-right font-bold">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        )}

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[#AE8220]/20">
            <h2 className="text-3xl font-bold text-[#AE8220] mb-7">More From OQVELLA</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Sticky Mobile Buy Now Bar (compact <= 15% mobile viewport) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FBF7EF]/95 backdrop-blur-sm border-t border-[#AE8220]/30 px-4 py-2.5 flex items-center justify-between gap-4 shadow-md">
        <div className="min-w-0">
          <p className="text-xs text-[#5C5549] truncate">{product.title}</p>
          <p className="tabular-nums text-sm font-bold text-[#2B2721]">{formattedPrice}</p>
        </div>
        <a
          href={buyUrl}
          target="_blank"
          rel="sponsored nofollow noopener"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <span>Buy Now</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Fullscreen Zoom Modal */}
      {zoomOpen && activeImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom preview"
            className="absolute top-5 right-5 p-2 bg-[#FBF7EF] border border-[#AE8220]/30 text-[#2B2721] rounded-[8px]"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activeImage}
            alt={product.title}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain rounded-[16px]"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
