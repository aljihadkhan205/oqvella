import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBaseApp, serveSsrHtml } from './src/server/app.ts';
import { runPriceRefreshJob } from './src/server/routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, _res, next) => {
    delete req.headers['x-client-ip'];
    next();
  });
  app.use(createBaseApp());
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      await serveSsrHtml(req, res, next, async () => {
        const indexPath = path.resolve(__dirname, 'index.html');
        const html = fs.readFileSync(indexPath, 'utf-8');
        return vite.transformIndexHtml(req.originalUrl, html);
      });
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));

    app.get('*', async (req, res, next) => {
      await serveSsrHtml(req, res, next, async () => fs.readFileSync(distIndexPath, 'utf-8'));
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
