import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runImageAlternativesSearch } from './image-alternatives-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  let query = '';
  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    query = typeof raw?.query === 'string' ? raw.query : '';
  } catch {
    return res.status(400).json({ error: 'Geçersiz JSON gövdesi.' });
  }

  const supabaseUrl =
    (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const anonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ??
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    ''
  ).trim();

  const result = await runImageAlternativesSearch(jwt, {
    supabaseUrl,
    serviceKey,
    anonKey: anonKey || undefined,
    unsplashAccessKey: process.env.UNSPLASH_ACCESS_KEY?.trim() || undefined,
    pexelsApiKey: process.env.PEXELS_API_KEY?.trim() || undefined,
  }, query);

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({ ok: true, urls: result.urls });
}
