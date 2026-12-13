import crypto from 'node:crypto';
import net from 'node:net';

const ALIEXPRESS_GATEWAY = 'https://api-sg.aliexpress.com/sync';

const ALLOWED_ALIEXPRESS_HOSTS = [
  'aliexpress.com',
  'aliexpress.us',
  'aliexpress.ru',
];

export class AliExpressApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function isPrivateOrLoopbackIp(host: string): boolean {
  const cleaned = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (cleaned === 'localhost' || cleaned.endsWith('.local') || cleaned.endsWith('.internal')) {
    return true;
  }
  const ipType = net.isIP(cleaned);
  if (ipType === 4) {
    const parts = cleaned.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  } else if (ipType === 6) {
    if (cleaned === '::1' || cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export function isAllowedAliExpressUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackIp(host)) return false;
    return ALLOWED_ALIEXPRESS_HOSTS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

export function validateExternalHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isPrivateOrLoopbackIp(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractAliExpressProductId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const pathMatch = parsed.pathname.match(/\/(?:item|i)\/(\d{6,25})(?:\.html)?/i);
    if (pathMatch?.[1]) return pathMatch[1];

    const queryKeys = ['productId', 'productIds', 'itemId', 'id'];
    for (const key of queryKeys) {
      const val = parsed.searchParams.get(key);
      if (val && /^\d{6,25}$/.test(val.trim())) {
        return val.trim();
      }
    }

    const fallbackMatch = rawUrl.match(/(\d{10,20})\.html/i);
    return fallbackMatch?.[1] ?? null;
  } catch {
    const fallbackMatch = rawUrl.match(/(\d{10,20})/);
    return fallbackMatch?.[1] ?? null;
  }
}

export async function resolveAliExpressUrl(
  inputUrl: string,
): Promise<{ resolvedUrl: string; productId: string | null }> {
  const trimmed = inputUrl.trim();
  if (!isAllowedAliExpressUrl(trimmed)) {
    throw new AliExpressApiError(
      'INVALID_URL',
      'Please enter a valid AliExpress URL (for example, aliexpress.com, m.aliexpress.com, or s.click.aliexpress.com).',
    );
  }

  const directId = extractAliExpressProductId(trimmed);
  if (directId && !trimmed.includes('s.click.') && !trimmed.includes('a.aliexpress.')) {
    return { resolvedUrl: trimmed, productId: directId };
  }

  let currentUrl = trimmed;
  for (let hop = 0; hop < 6; hop += 1) {
    if (!isAllowedAliExpressUrl(currentUrl)) {
      break;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'OQVELLA-Affiliate-Resolver/1.0',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timeout);

      const location = response.headers.get('location');
      if (location && response.status >= 300 && response.status < 400) {
        const nextUrl = new URL(location, currentUrl).toString();
        if (!isAllowedAliExpressUrl(nextUrl)) {
          break;
        }
        currentUrl = nextUrl;
        const foundId = extractAliExpressProductId(currentUrl);
        if (foundId) {
          return { resolvedUrl: currentUrl, productId: foundId };
        }
        continue;
      }

      if (response.url && isAllowedAliExpressUrl(response.url)) {
        currentUrl = response.url;
      }
      break;
    } catch {
      clearTimeout(timeout);
      break;
    }
  }

  return {
    resolvedUrl: currentUrl,
    productId: extractAliExpressProductId(currentUrl),
  };
}

export function signAliExpressParams(
  params: Record<string, string>,
  appSecret: string,
): string {
  const sortedKeys = Object.keys(params)
    .filter((k) => k !== 'sign' && params[k] !== undefined && params[k] !== '')
    .sort();
  const concatenated = sortedKeys.map((k) => `${k}${params[k]}`).join('');
  return crypto
    .createHmac('sha256', appSecret)
    .update(concatenated, 'utf8')
    .digest('hex')
    .toUpperCase();
}

export async function callAliExpressSync(
  method: string,
  businessParams: Record<string, string>,
): Promise<Record<string, unknown>> {
  const appKey = process.env['ALIEXPRESS_APP_KEY']?.trim();
  const appSecret = process.env['ALIEXPRESS_APP_SECRET']?.trim();

  if (!appKey || !appSecret) {
    throw new AliExpressApiError(
      'MISSING_KEYS',
      'API is not set up yet, please fill in the details by hand.',
    );
  }

  const params: Record<string, string> = {
    app_key: appKey,
    format: 'json',
    method,
    sign_method: 'sha256',
    timestamp: String(Date.now()),
    v: '2.0',
    ...businessParams,
  };

  params['sign'] = signAliExpressParams(params, appSecret);

  const body = new URLSearchParams(params);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(ALIEXPRESS_GATEWAY, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
      },
      body: body.toString(),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new AliExpressApiError(
        'HTTP_ERROR',
        `AliExpress gateway returned status ${response.status}.`,
      );
    }

    const json = (await response.json()) as Record<string, unknown>;
    if ('error_response' in json && json['error_response']) {
      const errObj = json['error_response'] as Record<string, unknown>;
      throw new AliExpressApiError(
        String(errObj['code'] ?? 'API_ERROR'),
        String(errObj['msg'] ?? errObj['sub_msg'] ?? 'AliExpress API returned an error.'),
      );
    }

    return json;
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof AliExpressApiError) throw err;
    throw new AliExpressApiError(
      'NETWORK_ERROR',
      'Could not reach the AliExpress Open Platform API. You can enter product details manually below.',
    );
  }
}

export interface ImportedProductDraft {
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
  isAvailable: boolean;
}

function parsePriceNumber(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/[^0-9.]/g, '');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num.toFixed(2) : null;
}

function parseDiscountPercent(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/[^0-9]/g, '');
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num > 0 && num <= 99 ? num : null;
}

function extractProductArray(rawResp: Record<string, unknown>): Record<string, unknown>[] {
  const root = rawResp['aliexpress_affiliate_productdetail_get_response'] as
    | Record<string, unknown>
    | undefined;
  const respResult = root?.['resp_result'] as Record<string, unknown> | undefined;
  const result = respResult?.['result'] as Record<string, unknown> | undefined;
  const productsNode = result?.['products'] as
    | Record<string, unknown>[]
    | { product?: Record<string, unknown>[] }
    | undefined;

  if (Array.isArray(productsNode)) return productsNode;
  if (productsNode && Array.isArray(productsNode.product)) return productsNode.product;
  return [];
}

function extractPromotionLink(rawResp: Record<string, unknown>): string | null {
  const root = rawResp['aliexpress_affiliate_link_generate_response'] as
    | Record<string, unknown>
    | undefined;
  const respResult = root?.['resp_result'] as Record<string, unknown> | undefined;
  const result = respResult?.['result'] as Record<string, unknown> | undefined;
  const linksNode = result?.['promotion_links'] as
    | Record<string, unknown>[]
    | { promotion_link?: Record<string, unknown>[] }
    | undefined;

  const list = Array.isArray(linksNode)
    ? linksNode
    : linksNode && Array.isArray(linksNode.promotion_link)
      ? linksNode.promotion_link
      : [];

  const first = list[0];
  const link = first?.['promotion_link'];
  return typeof link === 'string' && link.startsWith('http') ? link : null;
}

export function isShortAffiliateUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return host === 's.click.aliexpress.com' || host === 'a.aliexpress.com';
  } catch {
    return false;
  }
}

export async function fetchAliExpressProductDetails(options: {
  productId: string;
  sourceUrl: string;
  trackingId: string;
  targetCurrency: string;
  targetLanguage: string;
}): Promise<ImportedProductDraft> {
  const appKey = process.env['ALIEXPRESS_APP_KEY']?.trim();
  const appSecret = process.env['ALIEXPRESS_APP_SECRET']?.trim();
  if (!appKey || !appSecret) {
    throw new AliExpressApiError(
      'MISSING_KEYS',
      'API is not set up yet, please fill in the details by hand.',
    );
  }

  const trackingId =
    options.trackingId.trim() || process.env['ALIEXPRESS_TRACKING_ID']?.trim() || '';

  if (!trackingId) {
    throw new AliExpressApiError(
      'MISSING_TRACKING_ID',
      'AliExpress Tracking ID is not set. Add ALIEXPRESS_TRACKING_ID in Secrets or in Admin Settings.',
    );
  }

  const detailResp = await callAliExpressSync('aliexpress.affiliate.productdetail.get', {
    product_ids: options.productId,
    target_currency: options.targetCurrency || 'USD',
    target_language: options.targetLanguage || 'EN',
    tracking_id: trackingId,
    fields:
      'product_id,product_title,product_main_image_url,product_small_image_urls,product_video_url,target_sale_price,target_original_price,target_sale_price_currency,sale_price,original_price,discount,lastest_volume,promotion_link',
  });

  const items = extractProductArray(detailResp);
  if (items.length === 0) {
    throw new AliExpressApiError(
      'NOT_FOUND',
      'Product details were not returned by AliExpress Affiliate API (it may not be enrolled in the affiliate program or is unavailable).',
    );
  }

  const item = items[0]!;
  const canonicalUrl = `https://www.aliexpress.com/item/${options.productId}.html`;

  let promotionLink =
    typeof item['promotion_link'] === 'string' && item['promotion_link'].startsWith('http')
      ? item['promotion_link']
      : null;

  if (!promotionLink) {
    try {
      const linkResp = await callAliExpressSync('aliexpress.affiliate.link.generate', {
        promotion_link_type: '0',
        source_values: canonicalUrl,
        tracking_id: trackingId,
      });
      promotionLink = extractPromotionLink(linkResp);
    } catch {
      promotionLink = null;
    }
  }

  const mainImage =
    typeof item['product_main_image_url'] === 'string'
      ? item['product_main_image_url'].trim()
      : '';
  const smallImagesRaw = item['product_small_image_urls'] as
    | string[]
    | { string?: string[] }
    | undefined;
  const smallImages = Array.isArray(smallImagesRaw)
    ? smallImagesRaw
    : smallImagesRaw && Array.isArray(smallImagesRaw.string)
      ? smallImagesRaw.string
      : [];

  const images = Array.from(
    new Set([mainImage, ...smallImages].map((u) => String(u).trim()).filter((u) => u.startsWith('http'))),
  );

  const salePrice =
    parsePriceNumber(item['target_sale_price']) ??
    parsePriceNumber(item['sale_price']) ??
    '0.00';
  const originalPrice =
    parsePriceNumber(item['target_original_price']) ??
    parsePriceNumber(item['original_price']);
  const discountPercent = parseDiscountPercent(item['discount']);
  const rawVolume = item['lastest_volume'];
  const orderCount =
    rawVolume !== undefined && rawVolume !== null && Number.isFinite(Number(rawVolume))
      ? Number.parseInt(String(rawVolume), 10)
      : null;

  return {
    aliexpressProductId: String(item['product_id'] ?? options.productId),
    sourceUrl: options.sourceUrl || canonicalUrl,
    title: String(item['product_title'] ?? '').trim(),
    images,
    videoUrl:
      typeof item['product_video_url'] === 'string' ? item['product_video_url'].trim() : '',
    price: salePrice,
    originalPrice:
      originalPrice && Number.parseFloat(originalPrice) > Number.parseFloat(salePrice)
        ? originalPrice
        : null,
    discountPercent,
    currency: String(item['target_sale_price_currency'] ?? options.targetCurrency ?? 'USD'),
    rating: null,
    orderCount,
    affiliateUrl: promotionLink ?? '',
    affiliateLinkWarning: promotionLink
      ? undefined
      : 'Affiliate link generation failed; no affiliate URL was created automatically. Paste your affiliate promotion link manually below.',
    isAvailable: true,
  };
}
