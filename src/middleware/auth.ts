import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const DEFAULT_OWNER_EMAIL = 'aljihadhasan220@gmail.com';

export function getAllowedAdminEmails(): Set<string> {
  const configured = (process.env['ADMIN_EMAILS'] ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([DEFAULT_OWNER_EMAIL.toLowerCase(), ...configured]);
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').trim().toLowerCase();
    const allowlist = getAllowedAdminEmails();

    let isAdmin = Boolean(email && decoded.email_verified !== false && allowlist.has(email));

    if (!isAdmin && email) {
      const existing = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.uid, decoded.uid))
        .limit(1);
      if (existing[0]?.role === 'admin') {
        isAdmin = true;
      }
    }

    if (!isAdmin) {
      res.status(403).json({
        error: 'Forbidden: This account is not authorized to access the OQVELLA admin console.',
      });
      return;
    }

    await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || decoded.uid,
        role: 'admin',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: email || decoded.uid, role: 'admin' },
      });

    req.user = decoded;
    next();
  } catch (error) {
    console.error('Admin token verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
  }
};
