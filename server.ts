import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiRouter,
  handleAffiliateRedirect,
  handleRobots,
  handleSitemap,
  runPriceRefreshJob,
} from './src/server/routes.ts';
import { renderHtmlWithSeo } from './src/server/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT'] || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/go/:slug', handleAffiliateRedirect);
  app.get('/sitemap.xml', handleSitemap);
  app.get('/robots.txt', handleRobots);
  app.use(apiRouter);

  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/') || req.originalUrl.startsWith('/go/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const seo = await renderHtmlWithSeo(html, req.path);
        res.status(seo.status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(seo.html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/') || req.originalUrl.startsWith('/go/')) {
        next();
        return;
      }
      try {
        const baseHtml = fs.readFileSync(distIndexPath, 'utf-8');
        const seo = await renderHtmlWithSeo(baseHtml, req.path);
        res.status(seo.status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(seo.html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`OQVELLA server listening on http://0.0.0.0:${port}`);
  });

  // Daily background refresh for price & availability (skips gracefully if API keys are unset)
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  setInterval(() => {
    runPriceRefreshJob().catch((err) => {
      console.error('Scheduled price refresh error:', err);
    });
  }, ONE_DAY_MS);
}

startServer();
