import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runAiEditorial } from './ai-editorial-logic';

function cors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  cors(res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl =
    process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  /** Service role: admin doğrulama + RLS; asla yalnızca istemci anon anahtarına düşme. */
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    '';
  const anonKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';
  const openaiKey =
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.VITE_OPENAI_API_KEY?.trim() ||
    '';
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || '';

  const authHeader = req.headers.authorization;
  const jwt = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  let rawText = '';
  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body).rawText : req.body?.rawText;
    rawText = typeof raw === 'string' ? raw : '';
  } catch {
    return res.status(400).json({ error: 'Geçersiz JSON gövdesi.' });
  }

  const unsplashAccessKey = process.env.UNSPLASH_ACCESS_KEY ?? '';
  const pexelsApiKey = process.env.PEXELS_API_KEY ?? '';

  if (!openaiKey && !anthropicKey) {
    return res.status(503).json({
      error:
        'OPENAI_API_KEY veya ANTHROPIC_API_KEY yok; pırlanta özet motoru çalışmıyor. .env dosyasını güncelleyin.',
    });
  }

  const result = await runAiEditorial(rawText, jwt ?? '', {
    supabaseUrl: supabaseUrl ?? '',
    serviceKey: serviceKey ?? '',
    anonKey: anonKey ?? '',
    openaiKey: openaiKey ?? '',
    anthropicKey: anthropicKey ?? '',
    unsplashAccessKey: unsplashAccessKey || undefined,
    pexelsApiKey: pexelsApiKey || undefined,
  });

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }

  return res.status(200).json({
    title: result.title,
    summary: result.summary,
    body: result.body,
    appSummary: result.appSummary,
    socialHeadline: result.socialHeadline,
    ...(result.imageUrl != null && result.imageUrl !== '' ? { imageUrl: result.imageUrl } : {}),
    ...(Array.isArray(result.imageAlternatives) ? { imageAlternatives: result.imageAlternatives } : {}),
  });
}
