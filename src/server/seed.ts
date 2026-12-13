import { and, count, eq, inArray, like } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { productImages, products, settings } from '../db/schema.ts';

let seeded = false;

export const LEGACY_TO_CURRENT_IMAGES: Record<string, string> = {
  '/src/assets/images/hero_study_archive_1797163432592.jpg':
    '/src/assets/images/hero_cream_study_1797165717013.webp',
  '/src/assets/images/hero_cream_study_1797165717013.jpg':
    '/src/assets/images/hero_cream_study_1797165717013.webp',
  '/src/assets/images/product_brass_fountain_pen_1797163431127.jpg':
    '/src/assets/images/product_light_brass_pen_1797165716494.webp',
  '/src/assets/images/product_light_brass_pen_1797165716494.jpg':
    '/src/assets/images/product_light_brass_pen_1797165716494.webp',
  '/src/assets/images/product_leather_folio_1797163430715.jpg':
    '/src/assets/images/product_light_leather_folio_1797165717765.webp',
  '/src/assets/images/product_light_leather_folio_1797165717765.jpg':
    '/src/assets/images/product_light_leather_folio_1797165717765.webp',
  '/src/assets/images/product_emerald_banker_lamp_1797163432557.jpg':
    '/src/assets/images/product_light_brass_lamp_1797165718139.webp',
  '/src/assets/images/product_light_brass_lamp_1797165718139.jpg':
    '/src/assets/images/product_light_brass_lamp_1797165718139.webp',
  '/src/assets/images/product_pocket_chronometer_1797163432184.jpg':
    '/src/assets/images/product_light_pocket_watch_1797165718783.webp',
  '/src/assets/images/product_light_pocket_watch_1797165718783.jpg':
    '/src/assets/images/product_light_pocket_watch_1797165718783.webp',
  '/src/assets/images/product_walnut_bookend_clock_1797163432341.jpg':
    '/src/assets/images/product_light_walnut_clock_1797165717505.webp',
  '/src/assets/images/product_light_walnut_clock_1797165717505.jpg':
    '/src/assets/images/product_light_walnut_clock_1797165717505.webp',
};

const KNOWN_SAMPLE_SLUGS = [
  'solid-brass-engraved-fountain-pen',
  'emerald-cased-glass-banker-desk-lamp',
  'opal-glass-brushed-brass-dome-lamp',
  'full-grain-cognac-leather-a5-folio',
  'mechanical-skeleton-roman-pocket-watch',
  'walnut-brass-silent-study-desk-clock',
  'oak-brass-silent-study-desk-clock',
  'library-desk-brass-magnifying-loupe',
  'sunlit-linen-study-journal-set',
];

function sampleProductsWhereClause() {
  return and(
    inArray(products.slug, KNOWN_SAMPLE_SLUGS),
    like(products.affiliateUrl, 'https://www.aliexpress.com/w/wholesale-%'),
  );
}

export async function countSampleProducts(): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(products)
    .where(sampleProductsWhereClause());
  return Number(row?.value ?? 0);
}

export async function removeSampleProducts(): Promise<number> {
  const deleted = await db
    .delete(products)
    .where(sampleProductsWhereClause())
    .returning({ id: products.id });
  return deleted.length;
}

export async function ensureInitialData(): Promise<void> {
  if (seeded) return;

  try {
    const existingSettings = await db.select().from(settings).limit(1);
    if (existingSettings.length === 0) {
      await db.insert(settings).values({
        siteName: 'OQVELLA',
        logoUrl: '',
        announcementText:
          'CURATED OBJECTS FOR QUIET STUDY & THOUGHTFUL LIVING — EXPLORE THE ARCHIVE',
        announcementEnabled: true,
        heroTitle: 'Objects of Quiet Permanence',
        heroSubtitle:
          'An editorial curation of writing instruments, warm brass study lamps, hand-stitched folios, and analog desk companions.',
        heroImageUrl: '/src/assets/images/hero_cream_study_1797165717013.webp',
        heroCtaText: 'SHOP NOW!',
        heroCtaLink: '/catalog',
        socialLinks: {
          instagram: 'https://instagram.com',
          pinterest: 'https://pinterest.com',
          email: 'concierge@oqvella.example',
        },
        aliexpressTrackingId: process.env['ALIEXPRESS_TRACKING_ID'] ?? '',
        targetCurrency: 'USD',
        targetLanguage: 'EN',
      });
    } else {
      const current = existingSettings[0]!;
      const patch: Partial<typeof settings.$inferInsert> = {};
      if (current.heroCtaLink.startsWith('/category/')) {
        patch.heroCtaLink = '/catalog';
      }
      if (current.heroCtaText === 'Explore the Archive') {
        patch.heroCtaText = 'SHOP NOW!';
      }
      if (LEGACY_TO_CURRENT_IMAGES[current.heroImageUrl]) {
        patch.heroImageUrl = LEGACY_TO_CURRENT_IMAGES[current.heroImageUrl];
      }
      if (Object.keys(patch).length > 0) {
        await db.update(settings).set(patch).where(eq(settings.id, current.id));
      }
    }

    // Ensure any legacy .jpg local asset URLs already in DB point to optimized .webp assets
    const existingImages = await db.select().from(productImages);
    for (const img of existingImages) {
      const replacement = LEGACY_TO_CURRENT_IMAGES[img.url];
      if (replacement) {
        await db
          .update(productImages)
          .set({ url: replacement })
          .where(eq(productImages.id, img.id));
      }
    }

    seeded = true;
  } catch (error) {
    console.error('Initial settings check failed:', error);
    throw new Error('Failed to initialize storefront settings.', { cause: error });
  }
}
