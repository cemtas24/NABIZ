import type { VercelRequest, VercelResponse } from '@vercel/node';
import { suggestQuestions } from './suggest-questions-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body as { target?: string } | undefined;
  const target = body?.target === 'arena' ? 'arena' : 'nabiz';

  const openaiKey =
    (process.env.OPENAI_API_KEY ?? process.env.VITE_OPENAI_API_KEY ?? '').trim();
  const supabaseUrl =
    (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim() || '';
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const items = await suggestQuestions(openaiKey, target, {
    supabaseUrl: supabaseUrl || undefined,
    serviceKey: serviceKey || undefined,
  });
  return res.status(200).json({ items });
}
