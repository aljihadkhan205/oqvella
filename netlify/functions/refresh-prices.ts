import { runPriceRefreshJob } from '../../src/server/routes.ts';

export const config = {
  schedule: '0 3 * * *',
};

export default async function scheduledPriceRefresh(): Promise<Response> {
  try {
    const summary = await runPriceRefreshJob();
    return new Response(JSON.stringify(summary), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Netlify scheduled price refresh failed:', error);
    return new Response(JSON.stringify({ error: 'Price refresh job failed.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
