import type { VercelRequest, VercelResponse } from '@vercel/node';
import { deleteQuestionById } from './delete-question-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const rawBody = req.body;
  const body = typeof rawBody === 'object' && rawBody !== null ? (rawBody as { id?: string }) : {};
  const id = typeof body.id === 'string' ? body.id : '';

  const supabaseUrl =
    (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim() || '';
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!serviceKey) {
    console.error(
      '[arena-dashboard/api/delete-question.ts] SUPABASE_SERVICE_ROLE_KEY boş — Vercel/host ortamında env tanımlı değil.',
    );
  }

  const result = await deleteQuestionById(jwt, id, { supabaseUrl, serviceKey });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, id: result.deletedId });
}
