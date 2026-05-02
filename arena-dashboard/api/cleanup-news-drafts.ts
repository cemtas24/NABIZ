import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cleanupOldNewsDrafts } from './cleanup-news-drafts-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const body = (req.body ?? {}) as { keepHours?: unknown; mode?: unknown };
  const keepHours =
    typeof body.keepHours === 'number'
      ? body.keepHours
      : typeof body.keepHours === 'string'
        ? Number.parseInt(body.keepHours, 10)
        : 24;
  const mode = body.mode === 'hours' ? 'hours' : body.mode === 'sweep_1800' ? 'sweep_1800' : 'today';

  const result = await cleanupOldNewsDrafts(authHeader, jwt, {
    supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
    serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    cronSecret: (process.env.CRON_SECRET ?? '').trim() || undefined,
  }, keepHours, mode);

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, deleted: result.deleted });
}
