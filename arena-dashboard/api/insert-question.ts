import type { VercelRequest, VercelResponse } from '@vercel/node';
import { insertQuestionByJwt, type InsertQuestionPayload } from './insert-question-logic';

function parseBody(req: VercelRequest): InsertQuestionPayload | null {
  const raw = req.body;
  if (raw && typeof raw === 'object' && !Buffer.isBuffer(raw)) {
    const o = raw as Record<string, unknown>;
    const type = o.type === 'arena' ? 'arena' : 'nabiz';
    return {
      text: String(o.text ?? ''),
      option_a: String(o.option_a ?? ''),
      option_b: String(o.option_b ?? ''),
      option_c: String(o.option_c ?? ''),
      type,
      category: String(o.category ?? 'gundem'),
    };
  }
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  const supabaseUrl =
    (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim() || '';
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!serviceKey) {
    console.error('[arena-dashboard/api/insert-question.ts] SUPABASE_SERVICE_ROLE_KEY boş.');
  }

  const payload = parseBody(req);
  if (!payload) {
    return res.status(400).json({ error: 'JSON gövde gerekli: text, option_a, option_b, option_c?, type, category' });
  }

  const result = await insertQuestionByJwt(jwt, payload, { supabaseUrl, serviceKey });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, id: result.id });
}
