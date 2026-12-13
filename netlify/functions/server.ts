import serverless from 'serverless-http';
import { createBaseApp, loadBuiltIndexHtml, serveSsrHtml } from '../../src/server/app.ts';

const app = createBaseApp();
app.get('*', async (req, res, next) => {
  await serveSsrHtml(req, res, next, async () => loadBuiltIndexHtml());
});

const run = serverless(app);

export const handler = async (event: any, context: any) => {
  event.headers['x-client-ip'] = event.headers['x-nf-client-connection-ip'] || '';
  event.path = event.path.replace(/^\/\.netlify\/functions\/server/, '') || '/';
  return run(event, context);
};
