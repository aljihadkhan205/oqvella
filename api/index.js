// Vercel entry. server-build/ is created by "npm run build".
import { createBaseApp, loadBuiltIndexHtml, serveSsrHtml } from '../server-build/app.js';

const app = createBaseApp();
app.get('*', async (req, res, next) => {
  await serveSsrHtml(req, res, next, async () => loadBuiltIndexHtml());
});

export default function handler(req, res) {
  req.headers['x-client-ip'] = req.headers['x-real-ip'] || '';
  return app(req, res);
}
