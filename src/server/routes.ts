import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  clicks,
  messages,
  productImages,
  products,
  settings,
  subscribers,
} from '../db/schema.ts';
import {
  handleAdminLogin,
  handleAdminLogout,
  handleAdminSessionStatus,
  requireAdmin,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  AliExpressApiError,
  fetchAliExpressProductDetails,
  isShortAffiliateUrl,
  resolveAliExpressUrl,
  validateExternalHttpUrl,
} from './aliexpress.ts';
import {
  countSampleProducts,
  ensureInitialData,
  removeSampleProducts,
} from './seed.ts';
import { getPublicBaseUrl } from './seo.ts';

export const apiRouter = Router();

const rateLimitStore = new Map<string, number[]>();

function isRateLimited(bucket: string, ip: string, maxRequests = 5, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip || 'unknown'}`;
  const recent = (rateLimitStore.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateLimitStore.set(key, recent);
    return true;
  }
  recent.push(now);
  rateLimitStore.set(key, recent);
  if (rateLimitStore.size > 5000) {
    for (const [k, list] of rateLimitStore.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) {
        rateLimitStore.delete(k);
      }
    }
  }
  return false;
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function generateUniqueProductSlug(title: string, excludeId?: number): Promise<string> {
  const cleaned = slugify(title);
  const base = cleaned || `product-${excludeId ?? crypto.randomBytes(3).toString('hex')}`;
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, candidate))
      .limit(1);
    if (existing.length === 0 || (excludeId !== undefined && existing[0]?.id === excludeId)) {
      return candidate;
    }
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

function detectDeviceType(userAgent: string): 'mobile' | 'tablet' | 'desktop' {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(ua)) return 'mobile';
  return 'desktop';
}

function sanitizeReferrer(rawRef: string | undefined): string {
  if (!rawRef) return '';
  try {
    const parsed = new URL(rawRef);
    return `${parsed.origin}${parsed.pathname}`.slice(0, 200);
  } catch {
    return '';
  }
}

async function hydrateProducts<T extends { id: number }>(rows: T[]) {
  if (rows.length === 0) return [];
  const productIds = rows.map((r) => r.id);

  const [allImages, clickCounts] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    db
      .select({
        productId: clicks.productId,
        totalClicks: count(),
      })
      .from(clicks)
      .where(inArray(clicks.productId, productIds))
      .groupBy(clicks.productId),
  ]);

  const imagesByProduct = new Map<number, typeof allImages>();
  for (const img of allImages) {
    const arr = imagesByProduct.get(img.productId) ?? [];
    arr.push(img);
    imagesByProduct.set(img.productId, arr);
  }

  const clicksByProduct = new Map(clickCounts.map((c) => [c.productId, Number(c.totalClicks)]));

  return rows.map((row) => {
    const imgs = imagesByProduct.get(row.id) ?? [];
    const primary = imgs.find((i) => i.isPrimary) ?? imgs[0] ?? null;
    return {
      ...row,
      images: imgs,
      primaryImage: primary?.url ?? '',
      clickCount: clicksByProduct.get(row.id) ?? 0,
    };
  });
}

// ---------------------------------------------------------------------------
// PUBLIC STOREFRONT ENDPOINTS
// ---------------------------------------------------------------------------

apiRouter.get('/api/storefront/bootstrap', async (_req: Request, res: Response) => {
  try {
    await ensureInitialData();
    const [siteSettings] = await db.select().from(settings).limit(1);

    res.json({
      settings: siteSettings
        ? {
            siteName: siteSettings.siteName,
            logoUrl: siteSettings.logoUrl,
            announcementText: siteSettings.announcementText,
            announcementEnabled: siteSettings.announcementEnabled,
            heroTitle: siteSettings.heroTitle,
            heroSubtitle: siteSettings.heroSubtitle,
            heroImageUrl: siteSettings.heroImageUrl,
            heroCtaText: siteSettings.heroCtaText,
            heroCtaLink: siteSettings.heroCtaLink,
            socialLinks: siteSettings.socialLinks,
            targetCurrency: siteSettings.targetCurrency,
            targetLanguage: siteSettings.targetLanguage,
          }
        : null,
    });
  } catch (error) {
    console.error('Failed to load storefront bootstrap:', error);
    res.status(500).json({ error: 'Unable to load storefront configuration.' });
  }
});

apiRouter.get('/api/storefront/home', async (_req: Request, res: Response) => {
  try {
    await ensureInitialData();
    const featuredRows = await db
      .select()
      .from(products)
      .where(and(eq(products.status, 'published'), eq(products.isFeatured, true)))
      .orderBy(desc(products.createdAt))
      .limit(6);

    const latestRows = await db
      .select()
      .from(products)
      .where(eq(products.status, 'published'))
      .orderBy(desc(products.createdAt))
      .limit(6);

    const [featured, latest] = await Promise.all([
      hydrateProducts(featuredRows),
      hydrateProducts(latestRows),
    ]);

    res.json({ featured, latest });
  } catch (error) {
    console.error('Failed to load home products:', error);
    res.status(500).json({ error: 'Unable to load curated products.' });
  }
});

apiRouter.get('/api/storefront/products', async (req: Request, res: Response) => {
  try {
    await ensureInitialData();
    const searchQ = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'] : 'newest';
    const minPrice = Number.parseFloat(String(req.query['minPrice'] ?? ''));
    const maxPrice = Number.parseFloat(String(req.query['maxPrice'] ?? ''));
    const page = Math.max(1, Number.parseInt(String(req.query['page'] ?? '1'), 10) || 1);
    const limit = Math.min(24, Math.max(1, Number.parseInt(String(req.query['limit'] ?? '9'), 10) || 9));

    const conditions = [eq(products.status, 'published')];
    if (searchQ) {
      const pattern = `%${searchQ}%`;
      const searchCond = or(ilike(products.title, pattern), ilike(products.description, pattern));
      if (searchCond) conditions.push(searchCond);
    }
    if (Number.isFinite(minPrice) && minPrice >= 0) {
      conditions.push(gte(products.price, minPrice.toFixed(2)));
    }
    if (Number.isFinite(maxPrice) && maxPrice >= 0) {
      conditions.push(lte(products.price, maxPrice.toFixed(2)));
    }

    const whereClause = and(...conditions);

    const [totalRow] = await db
      .select({ value: count() })
      .from(products)
      .where(whereClause);
    const total = Number(totalRow?.value ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    let rows;
    if (sort === 'popular') {
      rows = await db
        .select({
          product: products,
          clicksTotal: sql<number>`count(${clicks.id})::int`,
        })
        .from(products)
        .leftJoin(clicks, eq(clicks.productId, products.id))
        .where(whereClause)
        .groupBy(products.id)
        .orderBy(desc(sql`count(${clicks.id})`), desc(products.createdAt))
        .limit(limit)
        .offset(offset);

      const items = await hydrateProducts(rows.map((r) => r.product));
      res.json({ items, total, page, totalPages });
      return;
    }

    const orderByCol =
      sort === 'price_asc'
        ? asc(products.price)
        : sort === 'price_desc'
          ? desc(products.price)
          : desc(products.createdAt);

    rows = await db
      .select()
      .from(products)
      .where(whereClause)
      .orderBy(orderByCol, desc(products.id))
      .limit(limit)
      .offset(offset);

    const items = await hydrateProducts(rows);
    res.json({ items, total, page, totalPages });
  } catch (error) {
    console.error('Failed to query storefront products:', error);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

apiRouter.get('/api/storefront/products/:slug', async (req: Request, res: Response) => {
  try {
    await ensureInitialData();
    const slug = String(req.params['slug'] ?? '').trim();
    const rows = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.status, 'published')))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [hydrated] = await hydrateProducts(rows);
    const product = hydrated!;

    const relatedRows = await db
      .select()
      .from(products)
      .where(and(eq(products.status, 'published'), sql`${products.id} != ${product.id}`))
      .orderBy(desc(products.createdAt))
      .limit(3);

    const related = await hydrateProducts(relatedRows);
    res.json({ product, related });
  } catch (error) {
    console.error('Failed to fetch product detail:', error);
    res.status(500).json({ error: 'Unable to load product details.' });
  }
});

apiRouter.post('/api/subscribers', async (req: Request, res: Response) => {
  try {
    if (isRateLimited('subscribers', req.ip ?? 'unknown', 6, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many signup attempts. Please try again in a few minutes.' });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    await db
      .insert(subscribers)
      .values({ email })
      .onConflictDoNothing({ target: subscribers.email });

    res.json({ ok: true, message: 'Thank you for joining the OQVELLA dispatch.' });
  } catch (error) {
    console.error('Failed to subscribe:', error);
    res.status(500).json({ error: 'Could not save subscription right now.' });
  }
});

apiRouter.post('/api/contact', async (req: Request, res: Response) => {
  try {
    if (isRateLimited('contact', req.ip ?? 'unknown', 5, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many messages sent. Please wait a few minutes before trying again.' });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const message = String(req.body?.message ?? '').trim();

    if (!name || !email || !message) {
      res.status(400).json({ error: 'Please complete your name, email, and message.' });
      return;
    }
    if (name.length > 120) {
      res.status(400).json({ error: 'Name must be 120 characters or fewer.' });
      return;
    }
    if (email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (message.length > 4000) {
      res.status(400).json({ error: 'Message must be 4,000 characters or fewer.' });
      return;
    }

    await db.insert(messages).values({ name, email, message });

    res.json({
      ok: true,
      message: 'Your inquiry has been received.',
    });
  } catch (error) {
    console.error('Failed to save contact message:', error);
    res.status(500).json({ error: 'Unable to send message right now.' });
  }
});

// ---------------------------------------------------------------------------
// REDIRECT TRACKER & SEO ROUTES
// ---------------------------------------------------------------------------

export async function handleAffiliateRedirect(req: Request, res: Response): Promise<void> {
  try {
    const slug = String(req.params['slug'] ?? '').trim();
    const rows = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.status, 'published')))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).send('Product not found.');
      return;
    }

    const product = rows[0]!;
    const safeDestination = validateExternalHttpUrl(product.affiliateUrl);
    if (!safeDestination) {
      res.status(400).send('Invalid affiliate destination URL.');
      return;
    }

    const referrer = sanitizeReferrer(req.get('referer'));
    const deviceType = detectDeviceType(req.get('user-agent') ?? '');

    await db.insert(clicks).values({
      productId: product.id,
      referrer,
      deviceType,
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.redirect(302, safeDestination);
  } catch (error) {
    console.error('Affiliate redirect error:', error);
    res.status(500).send('Unable to complete redirect.');
  }
}

export async function handleSitemap(_req: Request, res: Response): Promise<void> {
  try {
    await ensureInitialData();
    const baseUrl = getPublicBaseUrl();
    const prods = await db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(eq(products.status, 'published'));

    const staticPaths = [
      '',
      '/catalog',
      '/about',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/affiliate-disclosure',
    ];

    const urls = [
      ...staticPaths.map((p) => `<url><loc>${baseUrl}${p}</loc></url>`),
      ...prods.map(
        (p) =>
          `<url><loc>${baseUrl}/product/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod></url>`,
      ),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  } catch (error) {
    console.error('Sitemap generation failed:', error);
    res.status(500).send('Error generating sitemap');
  }
}

export function handleRobots(_req: Request, res: Response): void {
  const baseUrl = getPublicBaseUrl();
  const content = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/admin',
    'Disallow: /go/',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(content);
}

// ---------------------------------------------------------------------------
// PROTECTED ADMIN ENDPOINTS
// ---------------------------------------------------------------------------

apiRouter.get('/api/admin/session', handleAdminSessionStatus);
apiRouter.post('/api/admin/login', handleAdminLogin);
apiRouter.post('/api/admin/logout', handleAdminLogout);

apiRouter.get('/api/admin/me', requireAdmin, async (req: AuthRequest, res: Response) => {
  res.json({
    email: req.adminUser?.email ?? null,
    aliexpressConfigured: Boolean(
      process.env['ALIEXPRESS_APP_KEY']?.trim() && process.env['ALIEXPRESS_APP_SECRET']?.trim(),
    ),
    trackingIdConfigured: Boolean(process.env['ALIEXPRESS_TRACKING_ID']?.trim()),
  });
});

apiRouter.get('/api/admin/dashboard', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureInitialData();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      [totalProd],
      [pubProd],
      [unavailProd],
      [totalSubs],
      [totalMsgs],
      [cToday],
      [c7],
      [c30],
      sampleProductCount,
      topClicked,
      unavailableList,
    ] = await Promise.all([
      db.select({ value: count() }).from(products),
      db.select({ value: count() }).from(products).where(eq(products.status, 'published')),
      db.select({ value: count() }).from(products).where(eq(products.isAvailable, false)),
      db.select({ value: count() }).from(subscribers),
      db.select({ value: count() }).from(messages),
      db.select({ value: count() }).from(clicks).where(gte(clicks.clickedAt, startOfToday)),
      db.select({ value: count() }).from(clicks).where(gte(clicks.clickedAt, sevenDaysAgo)),
      db.select({ value: count() }).from(clicks).where(gte(clicks.clickedAt, thirtyDaysAgo)),
      countSampleProducts(),
      db
        .select({
          id: products.id,
          title: products.title,
          slug: products.slug,
          status: products.status,
          clickCount: sql<number>`count(${clicks.id})::int`,
        })
        .from(products)
        .leftJoin(clicks, eq(clicks.productId, products.id))
        .groupBy(products.id)
        .orderBy(desc(sql`count(${clicks.id})`), desc(products.updatedAt))
        .limit(8),
      db
        .select({
          id: products.id,
          title: products.title,
          slug: products.slug,
          priceUpdatedAt: products.priceUpdatedAt,
        })
        .from(products)
        .where(eq(products.isAvailable, false))
        .orderBy(desc(products.priceUpdatedAt)),
    ]);

    res.json({
      stats: {
        totalProducts: Number(totalProd?.value ?? 0),
        publishedProducts: Number(pubProd?.value ?? 0),
        unavailableProducts: Number(unavailProd?.value ?? 0),
        totalSubscribers: Number(totalSubs?.value ?? 0),
        totalMessages: Number(totalMsgs?.value ?? 0),
        sampleProductCount,
        clicksToday: Number(cToday?.value ?? 0),
        clicks7Days: Number(c7?.value ?? 0),
        clicks30Days: Number(c30?.value ?? 0),
      },
      topClickedProducts: topClicked,
      unavailableItems: unavailableList,
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ error: 'Unable to load dashboard metrics.' });
  }
});

apiRouter.post('/api/admin/sample-products/remove', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const removedCount = await removeSampleProducts();
    res.json({ ok: true, removedCount });
  } catch (error) {
    console.error('Failed to remove sample products:', error);
    res.status(500).json({ error: 'Failed to remove sample products.' });
  }
});

apiRouter.get('/api/admin/messages', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const items = await db.select().from(messages).orderBy(desc(messages.createdAt), desc(messages.id));
    res.json({ items });
  } catch (error) {
    console.error('Load messages error:', error);
    res.status(500).json({ error: 'Failed to load contact messages.' });
  }
});

apiRouter.delete('/api/admin/messages/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params['id']), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid message ID.' });
      return;
    }
    await db.delete(messages).where(eq(messages.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete message failed:', error);
    res.status(500).json({ error: 'Failed to delete message.' });
  }
});

apiRouter.get('/api/admin/subscribers', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const items = await db
      .select()
      .from(subscribers)
      .orderBy(desc(subscribers.subscribedAt), desc(subscribers.id));
    res.json({ items });
  } catch (error) {
    console.error('Load subscribers error:', error);
    res.status(500).json({ error: 'Failed to load subscribers.' });
  }
});

apiRouter.get('/api/admin/subscribers/export.csv', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const items = await db
      .select()
      .from(subscribers)
      .orderBy(desc(subscribers.subscribedAt), desc(subscribers.id));

    const header = 'id,email,subscribed_at';
    const lines = items.map((row) =>
      [
        escapeCsvCell(row.id),
        escapeCsvCell(row.email),
        escapeCsvCell(row.subscribedAt.toISOString()),
      ].join(','),
    );
    const csv = [header, ...lines].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="oqvella-subscribers.csv"');
    res.send(csv);
  } catch (error) {
    console.error('CSV export error:', error);
    res.status(500).json({ error: 'Failed to export subscribers CSV.' });
  }
});

apiRouter.delete('/api/admin/subscribers/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params['id']), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid subscriber ID.' });
      return;
    }
    await db.delete(subscribers).where(eq(subscribers.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete subscriber failed:', error);
    res.status(500).json({ error: 'Failed to delete subscriber.' });
  }
});

apiRouter.get('/api/admin/products', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';

    const conditions = [];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(ilike(products.title, pattern));
    }
    if (status === 'published' || status === 'draft') {
      conditions.push(eq(products.status, status));
    }

    const rows = await db
      .select()
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(products.updatedAt), desc(products.id));

    const items = await hydrateProducts(rows);
    res.json({ items });
  } catch (error) {
    console.error('Admin product list error:', error);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

apiRouter.get('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params['id']), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [hydrated] = await hydrateProducts(rows);
    res.json({ product: hydrated });
  } catch (error) {
    console.error('Admin single product error:', error);
    res.status(500).json({ error: 'Failed to load product.' });
  }
});

function sanitizeProductPayload(body: Record<string, unknown>) {
  const title = String(body['title'] ?? '').trim();
  const affiliateUrlRaw = String(body['affiliateUrl'] ?? '').trim();
  const safeAffiliateUrl = validateExternalHttpUrl(affiliateUrlRaw);
  if (!title) throw new Error('Product title is required.');
  if (!safeAffiliateUrl) throw new Error('A valid http(s) affiliate URL is required.');

  const priceNum = Number.parseFloat(String(body['price'] ?? '0'));
  if (!Number.isFinite(priceNum) || priceNum < 0) {
    throw new Error('Price must be a valid non-negative number.');
  }

  const origNum =
    body['originalPrice'] !== null && body['originalPrice'] !== undefined && String(body['originalPrice']).trim() !== ''
      ? Number.parseFloat(String(body['originalPrice']))
      : null;

  const discountVal =
    body['discountPercent'] !== null && body['discountPercent'] !== undefined && String(body['discountPercent']).trim() !== ''
      ? Number.parseInt(String(body['discountPercent']), 10)
      : origNum && origNum > priceNum
        ? Math.round(((origNum - priceNum) / origNum) * 100)
        : null;

  const ratingVal =
    body['rating'] !== null && body['rating'] !== undefined && String(body['rating']).trim() !== ''
      ? Number.parseFloat(String(body['rating']))
      : null;

  const orderVal =
    body['orderCount'] !== null && body['orderCount'] !== undefined && String(body['orderCount']).trim() !== ''
      ? Number.parseInt(String(body['orderCount']), 10)
      : null;

  const videoRaw = String(body['videoUrl'] ?? '').trim();
  const safeVideo = videoRaw ? validateExternalHttpUrl(videoRaw) ?? '' : '';

  const sourceRaw = String(body['sourceUrl'] ?? '').trim();
  const safeSource = sourceRaw ? validateExternalHttpUrl(sourceRaw) ?? '' : '';

  const rawImages = Array.isArray(body['images']) ? body['images'] : [];
  const cleanImages = rawImages
    .map((u) => String(u).trim())
    .filter((u) => u.startsWith('/src/assets/') || validateExternalHttpUrl(u) !== null);

  const specsRaw = Array.isArray(body['specifications']) ? body['specifications'] : [];
  const cleanSpecs = specsRaw
    .map((s: unknown) => {
      const obj = s as Record<string, unknown>;
      return {
        label: String(obj?.['label'] ?? '').trim(),
        value: String(obj?.['value'] ?? '').trim(),
      };
    })
    .filter((s) => s.label && s.value);

  const variantsRaw = Array.isArray(body['variants']) ? body['variants'] : [];
  const cleanVariants = variantsRaw
    .map((v: unknown) => {
      const obj = v as Record<string, unknown>;
      const opts = Array.isArray(obj?.['options'])
        ? obj['options'].map((o) => String(o).trim()).filter(Boolean)
        : [];
      return {
        name: String(obj?.['name'] ?? '').trim(),
        options: opts,
      };
    })
    .filter((v) => v.name && v.options.length > 0);

  const lockedFields = Array.isArray(body['lockedFields'])
    ? body['lockedFields'].map((f) => String(f))
    : [];

  return {
    title,
    slugInput: String(body['slug'] ?? '').trim(),
    aliexpressProductId: body['aliexpressProductId']
      ? String(body['aliexpressProductId']).trim()
      : null,
    sourceUrl: safeSource,
    description: String(body['description'] ?? '').trim(),
    specifications: cleanSpecs,
    variants: cleanVariants,
    videoUrl: safeVideo,
    price: priceNum.toFixed(2),
    originalPrice: origNum && Number.isFinite(origNum) && origNum > priceNum ? origNum.toFixed(2) : null,
    discountPercent: discountVal && discountVal > 0 && discountVal <= 99 ? discountVal : null,
    currency: String(body['currency'] ?? 'USD').trim().toUpperCase().slice(0, 6) || 'USD',
    rating:
      ratingVal !== null && Number.isFinite(ratingVal) && ratingVal > 0 && ratingVal <= 5
        ? ratingVal.toFixed(2)
        : null,
    orderCount:
      orderVal !== null && Number.isFinite(orderVal) && orderVal >= 0 ? orderVal : null,
    affiliateUrl: safeAffiliateUrl,
    status: body['status'] === 'published' ? 'published' : 'draft',
    isFeatured: Boolean(body['isFeatured']),
    isAvailable: body['isAvailable'] !== false,
    lockedFields,
    images: cleanImages,
  };
}

apiRouter.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = sanitizeProductPayload(req.body as Record<string, unknown>);
    const slug = await generateUniqueProductSlug(parsed.slugInput || parsed.title);
    const { images, slugInput: _ignored, ...dbFields } = parsed;

    const [created] = await db
      .insert(products)
      .values({
        ...dbFields,
        slug,
        priceUpdatedAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    if (created && images.length > 0) {
      await db.insert(productImages).values(
        images.map((url, idx) => ({
          productId: created.id,
          url,
          sortOrder: idx,
          isPrimary: idx === 0,
        })),
      );
    }

    const [hydrated] = await hydrateProducts([created!]);
    res.status(201).json({ product: hydrated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create product.';
    res.status(400).json({ error: message });
  }
});

apiRouter.put('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params['id']), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const parsed = sanitizeProductPayload(req.body as Record<string, unknown>);
    const slug = await generateUniqueProductSlug(parsed.slugInput || parsed.title, id);
    const { images, slugInput: _ignored, ...dbFields } = parsed;

    const priceChanged =
      existing.price !== dbFields.price ||
      existing.originalPrice !== dbFields.originalPrice ||
      existing.currency !== dbFields.currency;

    const [updated] = await db
      .update(products)
      .set({
        ...dbFields,
        slug,
        ...(priceChanged ? { priceUpdatedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    await db.delete(productImages).where(eq(productImages.productId, id));
    if (images.length > 0) {
      await db.insert(productImages).values(
        images.map((url, idx) => ({
          productId: id,
          url,
          sortOrder: idx,
          isPrimary: idx === 0,
        })),
      );
    }

    const [hydrated] = await hydrateProducts([updated]);
    res.json({ product: hydrated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update product.';
    res.status(400).json({ error: message });
  }
});

apiRouter.patch(
  '/api/admin/products/:id/toggle',
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number.parseInt(String(req.params['id']), 10);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }

      const patch: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
      if (req.body?.status === 'published' || req.body?.status === 'draft') {
        patch.status = req.body.status;
      }
      if (typeof req.body?.isFeatured === 'boolean') {
        patch.isFeatured = req.body.isFeatured;
      }

      const [updated] = await db
        .update(products)
        .set(patch)
        .where(eq(products.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      res.json({ product: updated });
    } catch (error) {
      console.error('Toggle product failed:', error);
      res.status(500).json({ error: 'Failed to update product state.' });
    }
  },
);

apiRouter.post(
  '/api/admin/products/bulk-delete',
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids
            .map((v: unknown) => Number.parseInt(String(v), 10))
            .filter((n: number) => Number.isFinite(n))
        : [];
      if (ids.length === 0) {
        res.status(400).json({ error: 'No valid product IDs provided.' });
        return;
      }
      await db.delete(products).where(inArray(products.id, ids));
      res.json({ ok: true, deletedCount: ids.length });
    } catch (error) {
      console.error('Bulk delete failed:', error);
      res.status(500).json({ error: 'Bulk delete failed.' });
    }
  },
);

apiRouter.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number.parseInt(String(req.params['id']), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    await db.delete(products).where(eq(products.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete product failed:', error);
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// Settings
apiRouter.get('/api/admin/settings', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureInitialData();
    const [row] = await db.select().from(settings).limit(1);
    res.json({ settings: row });
  } catch (error) {
    console.error('Get settings failed:', error);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

apiRouter.put('/api/admin/settings', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await ensureInitialData();
    const [existing] = await db.select().from(settings).limit(1);
    const body = req.body as Record<string, unknown>;

    const logoRaw = String(body['logoUrl'] ?? '').trim();
    const safeLogo =
      logoRaw.startsWith('/src/assets/') || validateExternalHttpUrl(logoRaw) ? logoRaw : '';

    const heroImgRaw = String(body['heroImageUrl'] ?? '').trim();
    const safeHeroImg =
      heroImgRaw.startsWith('/src/assets/') || validateExternalHttpUrl(heroImgRaw)
        ? heroImgRaw
        : existing?.heroImageUrl ?? '';

    const socialRaw = (body['socialLinks'] ?? {}) as Record<string, unknown>;
    const cleanSocial = {
      instagram: validateExternalHttpUrl(String(socialRaw['instagram'] ?? '')) ?? undefined,
      pinterest: validateExternalHttpUrl(String(socialRaw['pinterest'] ?? '')) ?? undefined,
      twitter: validateExternalHttpUrl(String(socialRaw['twitter'] ?? '')) ?? undefined,
      email: String(socialRaw['email'] ?? '').trim() || undefined,
    };

    const payload = {
      siteName: String(body['siteName'] ?? 'OQVELLA').trim() || 'OQVELLA',
      logoUrl: safeLogo,
      announcementText: String(body['announcementText'] ?? '').trim(),
      announcementEnabled: Boolean(body['announcementEnabled']),
      heroTitle: String(body['heroTitle'] ?? '').trim() || 'Objects of Quiet Permanence',
      heroSubtitle: String(body['heroSubtitle'] ?? '').trim(),
      heroImageUrl: safeHeroImg,
      heroCtaText: String(body['heroCtaText'] ?? 'SHOP NOW!').trim(),
      heroCtaLink: String(body['heroCtaLink'] ?? '/catalog').trim(),
      socialLinks: cleanSocial,
      aliexpressTrackingId: String(body['aliexpressTrackingId'] ?? '').trim(),
      targetCurrency: String(body['targetCurrency'] ?? 'USD').trim().toUpperCase() || 'USD',
      targetLanguage: String(body['targetLanguage'] ?? 'EN').trim().toUpperCase() || 'EN',
      updatedAt: new Date(),
    };

    if (existing) {
      const [updated] = await db
        .update(settings)
        .set(payload)
        .where(eq(settings.id, existing.id))
        .returning();
      res.json({ settings: updated });
    } else {
      const [created] = await db.insert(settings).values(payload).returning();
      res.json({ settings: created });
    }
  } catch (error) {
    console.error('Update settings failed:', error);
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

// AliExpress Auto-Import
apiRouter.post(
  '/api/admin/aliexpress/fetch',
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const rawUrl = String(req.body?.url ?? '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Please paste an AliExpress product URL.' });
      return;
    }

    const suggestedAffiliateUrl = isShortAffiliateUrl(rawUrl) ? rawUrl : undefined;

    let resolvedUrl = rawUrl;
    let productId: string | null = null;

    try {
      const resolved = await resolveAliExpressUrl(rawUrl);
      resolvedUrl = resolved.resolvedUrl;
      productId = resolved.productId;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid AliExpress URL.';
      res.status(400).json({ error: message });
      return;
    }

    const hasApiKeys = Boolean(
      process.env['ALIEXPRESS_APP_KEY']?.trim() && process.env['ALIEXPRESS_APP_SECRET']?.trim(),
    );

    if (!hasApiKeys) {
      res.json({
        mode: 'manual',
        reason: 'API is not set up yet, please fill in the details by hand.',
        resolvedUrl,
        extractedProductId: productId,
        suggestedAffiliateUrl,
      });
      return;
    }

    if (!productId) {
      res.json({
        mode: 'manual',
        reason:
          'Could not extract a numeric AliExpress product ID from that link. Please fill in the product details by hand.',
        resolvedUrl,
        extractedProductId: null,
        suggestedAffiliateUrl,
      });
      return;
    }

    try {
      const [siteSettings] = await db.select().from(settings).limit(1);
      const draft = await fetchAliExpressProductDetails({
        productId,
        sourceUrl: resolvedUrl,
        trackingId: siteSettings?.aliexpressTrackingId ?? '',
        targetCurrency: siteSettings?.targetCurrency ?? 'USD',
        targetLanguage: siteSettings?.targetLanguage ?? 'EN',
      });

      res.json({
        mode: 'api',
        draft,
        suggestedAffiliateUrl,
        note:
          draft.affiliateLinkWarning ||
          'Long description and structured specifications are not supplied by the AliExpress Affiliate API—write or refine them below before publishing.',
      });
    } catch (err) {
      const reason =
        err instanceof AliExpressApiError
          ? err.message
          : 'AliExpress API lookup failed. Please fill in the details by hand.';

      res.json({
        mode: 'manual',
        reason,
        resolvedUrl,
        extractedProductId: productId,
        suggestedAffiliateUrl,
      });
    }
  },
);

// Daily Freshness Job (and manual trigger)
export async function runPriceRefreshJob(): Promise<{
  checked: number;
  updated: number;
  unavailable: number;
  skippedReason?: string;
}> {
  const appKey = process.env['ALIEXPRESS_APP_KEY']?.trim();
  const appSecret = process.env['ALIEXPRESS_APP_SECRET']?.trim();
  if (!appKey || !appSecret) {
    return {
      checked: 0,
      updated: 0,
      unavailable: 0,
      skippedReason: 'AliExpress API keys are not configured on the server.',
    };
  }

  const [siteSettings] = await db.select().from(settings).limit(1);
  const trackingId =
    siteSettings?.aliexpressTrackingId?.trim() ||
    process.env['ALIEXPRESS_TRACKING_ID']?.trim() ||
    '';

  if (!trackingId) {
    return {
      checked: 0,
      updated: 0,
      unavailable: 0,
      skippedReason: 'AliExpress Tracking ID is not configured.',
    };
  }

  const trackedProducts = await db
    .select()
    .from(products)
    .where(sql`${products.aliexpressProductId} IS NOT NULL AND ${products.aliexpressProductId} != ''`);

  let updated = 0;
  let unavailable = 0;

  for (const prod of trackedProducts) {
    if (!prod.aliexpressProductId) continue;
    const locked = new Set(prod.lockedFields ?? []);

    try {
      const fresh = await fetchAliExpressProductDetails({
        productId: prod.aliexpressProductId,
        sourceUrl: prod.sourceUrl,
        trackingId,
        targetCurrency: siteSettings?.targetCurrency ?? prod.currency ?? 'USD',
        targetLanguage: siteSettings?.targetLanguage ?? 'EN',
      });

      const updates: Partial<typeof products.$inferInsert> = {
        isAvailable: true,
        priceUpdatedAt: new Date(),
        updatedAt: new Date(),
      };

      if (!locked.has('title') && fresh.title) updates.title = fresh.title;
      if (!locked.has('price')) updates.price = fresh.price;
      if (!locked.has('originalPrice')) updates.originalPrice = fresh.originalPrice;
      if (!locked.has('discountPercent')) updates.discountPercent = fresh.discountPercent;
      if (!locked.has('currency')) updates.currency = fresh.currency;
      if (!locked.has('orderCount')) updates.orderCount = fresh.orderCount;
      if (!locked.has('affiliateUrl') && fresh.affiliateUrl && fresh.affiliateUrl.trim() !== '') {
        updates.affiliateUrl = fresh.affiliateUrl;
      }

      await db.update(products).set(updates).where(eq(products.id, prod.id));
      updated += 1;
    } catch (err) {
      if (err instanceof AliExpressApiError && err.code === 'NOT_FOUND') {
        await db
          .update(products)
          .set({ isAvailable: false, priceUpdatedAt: new Date(), updatedAt: new Date() })
          .where(eq(products.id, prod.id));
        unavailable += 1;
      }
    }
  }

  return { checked: trackedProducts.length, updated, unavailable };
}

apiRouter.post('/api/admin/sync-prices', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const summary = await runPriceRefreshJob();
    res.json(summary);
  } catch (error) {
    console.error('Manual price sync failed:', error);
    res.status(500).json({ error: 'Price refresh job failed.' });
  }
});
