import crypto from 'node:crypto';
import type { Request } from 'express';
import { and, count, eq, gte, lt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { rateEvents } from '../db/schema.ts';

// Stored in the database because serverless functions do not share memory.
// req.ip is set by Express; the Vercel and Netlify wrappers pass the real visitor IP in x-client-ip.
export function bucketFor(action: string, req: Request): string {
  const ip = String(req.headers['x-client-ip'] || req.ip || 'unknown');
  return `${action}:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24)}`;
}

const WINDOW_MS = 15 * 60 * 1000;

/** Records one event and returns false when the bucket has gone over its limit. */
export async function takeToken(bucket: string, limit: number): Promise<boolean> {
  await db.delete(rateEvents).where(lt(rateEvents.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)));
  await db.insert(rateEvents).values({ bucket });
  const [row] = await db
    .select({ value: count() })
    .from(rateEvents)
    .where(and(eq(rateEvents.bucket, bucket), gte(rateEvents.createdAt, new Date(Date.now() - WINDOW_MS))));
  return Number(row?.value ?? 0) <= limit;
}

export async function clearBucket(bucket: string): Promise<void> {
  await db.delete(rateEvents).where(eq(rateEvents.bucket, bucket));
}
