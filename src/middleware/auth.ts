import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { bucketFor, clearBucket, takeToken } from '../server/rate-limit.ts';

export interface AdminUser {
  email: string;
}

export interface AuthRequest extends Request {
  adminUser?: AdminUser;
}

const SESSION_COOKIE_NAME = 'oqvella_admin_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

/** Returns a reason when the server is not safely configured, otherwise null. */
export function authConfigProblem(): string | null {
  if (getAllowedAdminEmails().size === 0) return 'ADMIN_EMAILS is not set.';
  if ((process.env['ADMIN_PASSWORD']?.trim() ?? '').length < 12) return 'ADMIN_PASSWORD must be at least 12 characters.';
  if ((process.env['SESSION_SECRET']?.trim() ?? '').length < 32) return 'SESSION_SECRET must be at least 32 characters.';
  return null;
}

// The password is part of the signing key, so changing it signs everyone out.
function getSessionSecret(): string {
  return `${process.env['SESSION_SECRET']?.trim()}:${process.env['ADMIN_PASSWORD']?.trim()}`;
}

export function getAllowedAdminEmails(): Set<string> {
  return new Set(
    (process.env['ADMIN_EMAILS'] ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

function verifyConstantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function createSessionToken(email: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    email,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifySessionToken(token: string): AdminUser | null {
  if (authConfigProblem()) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      email?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.email !== 'string' || typeof decoded.exp !== 'number') {
      return null;
    }
    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { email: decoded.email.trim().toLowerCase() };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function buildSessionCookieHeader(req: Request, value: string, maxAgeSeconds: number): string {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] ?? '')
      .split(',')[0]
      ?.trim()
      .toLowerCase() === 'https';

  const attributes = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    attributes.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attributes.push('SameSite=Lax');
  }
  return attributes.join('; ');
}

function setSessionCookie(req: Request, res: Response, email: string): void {
  const token = createSessionToken(email);
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, SESSION_TTL_SECONDS));
}

function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0));
}

function passesCsrfCheck(req: Request): boolean {
  if (req.get('x-requested-with') === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.get('origin');
  const host = String(req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

export function getAdminFromRequest(req: Request): AdminUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const user = verifySessionToken(rawToken);
  if (!user) return null;
  const allowlist = getAllowedAdminEmails();
  if (!allowlist.has(user.email)) return null;
  return user;
}

export async function handleAdminSessionStatus(req: Request, res: Response): Promise<void> {
  try {
    const adminUser = getAdminFromRequest(req);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      authenticated: Boolean(adminUser),
      email: adminUser?.email ?? null,
      needsInitialSetup: false,
      aliexpressConfigured: Boolean(
        process.env['ALIEXPRESS_APP_KEY']?.trim() && process.env['ALIEXPRESS_APP_SECRET']?.trim(),
      ),
      trackingIdConfigured: Boolean(process.env['ALIEXPRESS_TRACKING_ID']?.trim()),
    });
  } catch (error) {
    console.error('Admin session status failed:', error);
    res.status(500).json({ error: 'Unable to check admin session status.' });
  }
}

export async function handleAdminLogin(req: Request, res: Response): Promise<void> {
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Forbidden: Invalid request origin.' });
    return;
  }
  const problem = authConfigProblem();
  if (problem) {
    res.status(503).json({ error: `Admin login is not configured: ${problem}` });
    return;
  }

  try {
    const bucket = bucketFor('login', req);
    if (!(await takeToken(bucket, 5))) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const passwordOk = verifyConstantTimeEqual(password, process.env['ADMIN_PASSWORD']!.trim());
    if (!passwordOk || !getAllowedAdminEmails().has(email)) {
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    await clearBucket(bucket);
    setSessionCookie(req, res, email);
    res.json({ ok: true, email });
  } catch (error) {
    console.error('Admin login failed:', error);
    res.status(500).json({ error: 'Sign-in failed. Check the database connection and tables.' });
  }
}

export function handleAdminLogout(req: Request, res: Response): void {
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Forbidden: Invalid request origin.' });
    return;
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    res.status(401).json({ error: 'Unauthorized: Please sign in as administrator.' });
    return;
  }

  const parsedUser = verifySessionToken(rawToken);
  if (!parsedUser) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired administrator session.' });
    return;
  }

  const allowlist = getAllowedAdminEmails();
  if (!allowlist.has(parsedUser.email)) {
    res.status(403).json({
      error: 'Forbidden: This account is not authorized to access the OQVELLA admin console.',
    });
    return;
  }

  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Forbidden: Cross-site request check failed.' });
    return;
  }

  req.adminUser = parsedUser;
  next();
};
