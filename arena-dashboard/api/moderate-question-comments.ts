import type { VercelRequest, VercelResponse } from '@vercel/node';
import { moderateQuestionComments } from './moderate-question-comments-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const rawBody = req.body;
  const parsed =
    typeof rawBody === 'object' && rawBody !== null ? (rawBody as { action?: string; ids?: string[] }) : {};
  const rawAction = parsed.action;
  const ids = Array.isArray(parsed.ids) ? parsed.ids : [];
  let action: 'delete' | 'spam_true' | 'spam_false';
  if (rawAction === 'spam_true') action = 'spam_true';
  else if (rawAction === 'spam_false') action = 'spam_false';
  else if (rawAction === 'delete') action = 'delete';
  else return res.status(400).json({ error: 'action: delete | spam_true | spam_false gerekli.' });

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!serviceKey) {
    console.error(
      '[arena-dashboard/api/moderate-question-comments.ts] SUPABASE_SERVICE_ROLE_KEY boş — Vercel env kontrol edin.',
    );
  }

  const result = await moderateQuestionComments(jwt, { action, ids }, {
    supabaseUrl,
    serviceKey,
  });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, affected: result.affected });
}
