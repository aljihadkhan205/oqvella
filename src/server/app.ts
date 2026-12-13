import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  apiRouter,
  handleAffiliateRedirect,
  handleRobots,
  handleSitemap,
} from './routes.ts';
import { renderHtmlWithSeo } from './seo.ts';

export function createBaseApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/go/:slug', handleAffiliateRedirect);
  app.get('/sitemap.xml', handleSitemap);
  app.get('/robots.txt', handleRobots);
  app.use(apiRouter);

  return app;
}

export function loadBuiltIndexHtml(): string {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf-8');
    }
  }
  throw new Error('Could not locate built dist/index.html template.');
}

export async function serveSsrHtml(
  req: Request,
  res: Response,
  next: NextFunction,
  getHtmlTemplate: () => Promise<string>,
): Promise<void> {
  if (req.originalUrl.startsWith('/api/') || req.originalUrl.startsWith('/go/')) {
    if (req.originalUrl.startsWith('/api/')) {
      res.status(404).json({ error: 'API endpoint not found.' });
      return;
    }
    next();
    return;
  }

  try {
    const baseHtml = await getHtmlTemplate();
    const seo = await renderHtmlWithSeo(baseHtml, req.path);
    res.status(seo.status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(seo.html);
  } catch (err) {
    next(err);
  }
}
