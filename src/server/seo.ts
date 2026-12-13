import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { productImages, products, settings } from '../db/schema.ts';
import { ensureInitialData } from './seed.ts';

export function getPublicBaseUrl(): string {
  const candidates = [
    process.env['APP_URL']?.trim(),
    process.env['URL']?.trim(),
    process.env['VERCEL_PROJECT_PRODUCTION_URL']?.trim()
      ? `https://${process.env['VERCEL_PROJECT_PRODUCTION_URL']!.trim().replace(/^https?:\/\//i, '')}`
      : '',
    process.env['VERCEL_URL']?.trim()
      ? `https://${process.env['VERCEL_URL']!.trim().replace(/^https?:\/\//i, '')}`
      : '',
  ];

  for (const candidate of candidates) {
    if (candidate && /^https?:\/\//i.test(candidate) && !candidate.includes('MY_APP_URL')) {
      return candidate.replace(/\/$/, '');
    }
  }

  const port = Number(process.env['PORT'] || 3000);
  return `http://127.0.0.1:${port}`;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAbsoluteUrl(baseUrl: string, pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${baseUrl}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;
}

export async function renderHtmlWithSeo(
  baseHtml: string,
  rawPath: string,
): Promise<{ html: string; status: number }> {
  await ensureInitialData();
  const baseUrl = getPublicBaseUrl();
  const [siteSettings] = await db.select().from(settings).limit(1);

  const siteName = siteSettings?.siteName || 'OQVELLA';
  const heroImage =
    siteSettings?.heroImageUrl || '/src/assets/images/hero_cream_study_1797165717013.webp';

  const cleanPath =
    rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath || '/';

  let status = 200;
  let title = `${siteName} — Curated Study Instruments & Timeless Objects`;
  let description =
    'Discover curated writing instruments, brass desk lamps, leather folios, and timeless analog objects on OQVELLA.';
  let ogType = 'website';
  let image = resolveAbsoluteUrl(baseUrl, heroImage);
  let robotsMeta = 'index, follow';
  let jsonLd: Record<string, unknown> | null = null;

  if (cleanPath === '/') {
    status = 200;
  } else if (cleanPath === '/catalog' || cleanPath === '/search') {
    title = `Catalog — ${siteName}`;
    description = `Browse and search all curated products on ${siteName}.`;
  } else if (cleanPath === '/about') {
    title = `About — ${siteName}`;
    description = `Learn about the curatorial philosophy behind ${siteName}.`;
  } else if (cleanPath === '/contact') {
    title = `Contact — ${siteName}`;
    description = `Reach the ${siteName} editorial and curation desk.`;
  } else if (cleanPath === '/affiliate-disclosure') {
    title = `Affiliate Disclosure — ${siteName}`;
    description = `Transparency disclosure for affiliate links on ${siteName}.`;
  } else if (cleanPath === '/privacy-policy') {
    title = `Privacy Policy — ${siteName}`;
    description = `Privacy practices for visitors to ${siteName}.`;
  } else if (cleanPath === '/terms') {
    title = `Terms of Use — ${siteName}`;
    description = `Terms and conditions governing use of ${siteName}.`;
  } else if (cleanPath === '/admin') {
    title = `Admin Console — ${siteName}`;
    description = `Protected ${siteName} administration portal.`;
    robotsMeta = 'noindex, nofollow';
  } else if (cleanPath.startsWith('/product/')) {
    const slug = decodeURIComponent(cleanPath.slice('/product/'.length)).trim();
    const rows = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.status, 'published')))
      .limit(1);

    if (rows.length === 0) {
      status = 404;
      title = `Object Not Found — ${siteName}`;
      description = 'The requested product could not be found.';
      robotsMeta = 'noindex, nofollow';
    } else {
      const product = rows[0]!;
      const imgs = await db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.sortOrder), asc(productImages.id));

      const primary = imgs.find((i) => i.isPrimary) ?? imgs[0];
      if (primary?.url) {
        image = resolveAbsoluteUrl(baseUrl, primary.url);
      }

      title = `${product.title} — ${siteName}`;
      description =
        product.description?.trim().slice(0, 155) ||
        `Explore ${product.title} curated by ${siteName}.`;
      ogType = 'product';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description,
        image: imgs.map((i) => resolveAbsoluteUrl(baseUrl, i.url)),
        offers: {
          '@type': 'Offer',
          price: product.price,
          priceCurrency: product.currency || 'USD',
          availability: product.isAvailable
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          url: `${baseUrl}/product/${product.slug}`,
        },
      };
    }
  } else {
    status = 404;
    title = `Page Not Found — ${siteName}`;
    description = 'The requested page could not be found.';
    robotsMeta = 'noindex, nofollow';
  }

  const canonicalUrl = `${baseUrl}${cleanPath}`;
  const escTitle = escapeHtmlAttr(title);
  const escDesc = escapeHtmlAttr(description);
  const escSite = escapeHtmlAttr(siteName);
  const escImage = escapeHtmlAttr(image);
  const escCanonical = escapeHtmlAttr(canonicalUrl);
  const escOgType = escapeHtmlAttr(ogType);

  let html = baseHtml;

  // Strip existing SEO tags injected in template so replacements stay deduplicated
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  html = html.replace(/<meta\s+name="(?:description|robots|twitter:[^"]+)"[^>]*>/gi, '');
  html = html.replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '');
  html = html.replace(/<link\s+rel="canonical"[^>]*>/gi, '');
  html = html.replace(/<script\s+id="oqvella-jsonld"[\s\S]*?<\/script>/gi, '');

  const headTags = [
    `<title>${escTitle}</title>`,
    `<meta name="description" content="${escDesc}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(robotsMeta)}" />`,
    `<link rel="canonical" href="${escCanonical}" />`,
    `<meta property="og:title" content="${escTitle}" />`,
    `<meta property="og:description" content="${escDesc}" />`,
    `<meta property="og:type" content="${escOgType}" />`,
    `<meta property="og:url" content="${escCanonical}" />`,
    `<meta property="og:site_name" content="${escSite}" />`,
    ...(escImage ? [`<meta property="og:image" content="${escImage}" />`] : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escTitle}" />`,
    `<meta name="twitter:description" content="${escDesc}" />`,
    ...(escImage ? [`<meta name="twitter:image" content="${escImage}" />`] : []),
    ...(jsonLd
      ? [
          `<script id="oqvella-jsonld" type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
        ]
      : []),
  ].join('\n    ');

  html = html.replace('</head>', `    ${headTags}\n  </head>`);
  return { html, status };
}
