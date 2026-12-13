import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ProductItem, StoreSettings } from '../types/store.ts';
import { EditorialImage } from '../components/EditorialImage.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';

interface HomePageProps {
  settings: StoreSettings | null;
}

export function HomePage({ settings }: HomePageProps) {
  const [featured, setFeatured] = useState<ProductItem[]>([]);
  const [latest, setLatest] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subStatus, setSubStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch('/api/storefront/home')
      .then(async (r) => {
        if (!r.ok) throw new Error('Unable to load curated products.');
        return r.json() as Promise<{ featured: ProductItem[]; latest: ProductItem[] }>;
      })
      .then((data) => {
        if (!active) return;
        setFeatured(data.featured ?? []);
        setLatest(data.latest ?? []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load curated products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setSubStatus(null);
    try {
      const resp = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok) {
        setSubStatus({ type: 'err', text: data.error || 'Subscription failed.' });
      } else {
        setSubStatus({ type: 'ok', text: data.message || 'Subscribed to the dispatch.' });
        setEmail('');
      }
    } catch {
      setSubStatus({ type: 'err', text: 'Network error. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const siteName = settings?.siteName || 'OQVELLA';
  const heroTitle = settings?.heroTitle || 'Objects of Quiet Permanence';
  const heroSubtitle =
    settings?.heroSubtitle ||
    'An editorial curation of writing instruments, warm brass study lamps, hand-stitched folios, and analog desk companions.';
  const heroImage =
    settings?.heroImageUrl || '/src/assets/images/hero_cream_study_1797165717013.webp';
  const heroCtaText = settings?.heroCtaText || 'SHOP NOW!';
  const heroCtaLink =
    settings?.heroCtaLink && !settings.heroCtaLink.startsWith('/category/')
      ? settings.heroCtaLink
      : '/catalog';

  return (
    <div>
      <SeoHead
        title={`${siteName} — Curated Desk, Reading & Study Finds`}
        description="Discover curated desk, reading and study objects: lamps, pens, leather journals and clocks. Browse the collection and shop through AliExpress."
        image="/og-image.jpg"
      />

      {/* Full-width warm, light Hero photo with centered cream card */}
      <section className="relative w-full min-h-[460px] sm:min-h-[540px] flex items-center justify-center overflow-hidden px-5 py-14">
        <EditorialImage
          src={heroImage}
          alt={heroTitle}
          priority
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#2B2721]/15 pointer-events-none"
        />

        <div className="relative z-10 w-full max-w-xl bg-[#FBF7EF]/95 backdrop-blur-xs border border-[#AE8220]/25 rounded-[24px] px-7 py-10 sm:px-12 sm:py-12 text-center shadow-lg space-y-5">
          <h1 className="text-3xl sm:text-5xl font-bold text-[#AE8220] leading-tight">
            {heroTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#2B2721] leading-relaxed">
            {heroSubtitle}
          </p>
          <div className="pt-1">
            <Link
              to={heroCtaLink}
              className="inline-flex items-center justify-center px-8 py-3.5 bg-[#AE8220] text-[#FBF7EF] text-sm sm:text-base font-bold rounded-[8px] hover:bg-[#966E18] transition-colors whitespace-nowrap"
            >
              {heroCtaText}
            </Link>
          </div>
        </div>
      </section>

      {/* Product Sections directly below Hero (Featured first, then Latest) */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 space-y-16">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-96 bg-white border border-[#AE8220]/15 rounded-[24px] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 bg-white border border-red-300 text-sm text-[#2B2721] rounded-[24px]">
            {error}
          </div>
        ) : featured.length === 0 && latest.length === 0 ? (
          <div className="bg-white border border-[#AE8220]/20 rounded-[24px] px-6 py-14 text-center space-y-3 shadow-sm">
            <h2 className="text-3xl font-bold text-[#AE8220]">Collection Coming Soon</h2>
            <p className="text-sm text-[#2B2721] max-w-md mx-auto">
              New study instruments and curated objects are currently being prepared. Subscribe below
              for updates when items are published.
            </p>
          </div>
        ) : (
          <>
            {featured.length > 0 && (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 text-center sm:text-left">
                  <div>
                    <h2 className="text-3xl sm:text-4xl font-bold text-[#AE8220]">
                      Featured Collection
                    </h2>
                    <p className="text-sm sm:text-base text-[#2B2721] mt-1.5">
                      Highlighted study instruments and enduring desk objects.
                    </p>
                  </div>
                  <Link
                    to="/catalog"
                    className="inline-flex items-center justify-center px-5 py-2.5 border border-[#AE8220] text-[#AE8220] text-sm font-bold rounded-[8px] hover:bg-[#AE8220] hover:text-[#FBF7EF] transition-colors whitespace-nowrap self-center sm:self-auto"
                  >
                    Browse Full Catalog
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {featured.map((product) => (
                    <ProductCard key={`feat-${product.id}`} product={product} />
                  ))}
                </div>
              </div>
            )}

            {latest.length > 0 && (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 text-center sm:text-left">
                  <div>
                    <h2 className="text-3xl sm:text-4xl font-bold text-[#AE8220]">
                      Latest Arrivals
                    </h2>
                    <p className="text-sm sm:text-base text-[#2B2721] mt-1.5">
                      Recent additions to the curated OQVELLA catalog.
                    </p>
                  </div>
                  {featured.length === 0 && (
                    <Link
                      to="/catalog"
                      className="inline-flex items-center justify-center px-5 py-2.5 border border-[#AE8220] text-[#AE8220] text-sm font-bold rounded-[8px] hover:bg-[#AE8220] hover:text-[#FBF7EF] transition-colors whitespace-nowrap self-center sm:self-auto"
                    >
                      Browse Full Catalog
                    </Link>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {latest.map((product) => (
                    <ProductCard key={`latest-${product.id}`} product={product} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Wavy Divider */}
      <div className="w-full overflow-hidden leading-none bg-[#FBF7EF]" aria-hidden="true">
        <svg
          viewBox="0 0 1440 72"
          preserveAspectRatio="none"
          className="w-full h-10 sm:h-14 block fill-[#AE8220]"
        >
          <path d="M0,36 C240,76 480,-4 720,36 C960,76 1200,-4 1440,36 L1440,72 L0,72 Z" />
        </svg>
      </div>

      {/* Gold Email Signup Section with White "Sign Up Today!" Button */}
      <section className="bg-[#AE8220] text-[#FBF7EF] px-5 sm:px-8 py-14 sm:py-16 text-center border-b border-[#FBF7EF]/20">
        <div className="max-w-xl mx-auto space-y-4">
          <h2 className="text-3xl sm:text-4xl font-bold text-[#FBF7EF]">
            Join the {siteName} Dispatch
          </h2>
          <p className="text-sm sm:text-base text-[#FBF7EF]/90">
            Receive quiet notes whenever new curated desk objects enter the catalog.
          </p>

          <form
            onSubmit={handleSubscribe}
            className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 px-4 py-3 bg-[#FBF7EF] text-[#2B2721] placeholder:text-[#5C5549] rounded-[8px] text-sm focus:outline-none focus:ring-2 focus:ring-white"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-7 py-3 bg-white text-[#AE8220] text-sm font-bold rounded-[8px] hover:bg-[#FBF7EF] disabled:opacity-70 transition-colors whitespace-nowrap"
            >
              {submitting ? 'Signing Up...' : 'Sign Up Today!'}
            </button>
          </form>

          {subStatus && (
            <p className="text-xs sm:text-sm text-white pt-1">{subStatus.text}</p>
          )}
        </div>
      </section>
    </div>
  );
}
