import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateSocialContents } from './generate-social-content-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const body = (req.body ?? {}) as { limit?: unknown };
  const limit =
    typeof body.limit === 'number'
      ? body.limit
      : typeof body.limit === 'string'
        ? Number.parseInt(body.limit, 10)
        : 48;

  const out = await generateSocialContents(
    authHeader,
    jwt,
    {
      supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
      serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
      cronSecret: (process.env.CRON_SECRET ?? '').trim() || undefined,
    },
    limit,
  );
  if (!out.ok) return res.status(out.status).json({ error: out.error });
  return res.status(200).json({ ok: true, generated: out.generated });
}
