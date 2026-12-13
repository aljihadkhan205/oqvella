import crypto from 'node:crypto';
import { runPriceRefreshJob } from '../../server-build/app.js';

const hash = (v) => crypto.createHash('sha256').update(v).digest();

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !crypto.timingSafeEqual(hash(req.headers.authorization || ''), hash(`Bearer ${secret}`))) {
    res.status(401).json({ error: 'Unauthorized cron request.' });
    return;
  }
  try {
    res.status(200).json(await runPriceRefreshJob());
  } catch (error) {
    console.error('Price refresh failed:', error);
    res.status(500).json({ error: 'Price refresh job failed.' });
  }
}
