import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runNewsScraper } from './run-news-scraper-logic';
import { generateSocialContents } from './generate-social-content-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const body = (req.body ?? {}) as { limit?: unknown; category?: unknown };
  const limitNum =
    typeof body.limit === 'number'
      ? body.limit
      : typeof body.limit === 'string'
        ? Number.parseInt(body.limit, 10)
        : 64;
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().toLowerCase()
      : undefined;

  const result = await runNewsScraper(authHeader, jwt, {
    supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
    serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    cronSecret: (process.env.CRON_SECRET ?? '').trim() || undefined,
  }, limitNum, { background: false, category });

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error, output: result.output ?? '' });
  }
  const gen = await generateSocialContents(authHeader, jwt, {
    supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
    serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    cronSecret: (process.env.CRON_SECRET ?? '').trim() || undefined,
  }, 96);
  return res.status(200).json({ ok: true, output: result.output, social_generated: gen.ok ? gen.generated : 0 });
}
