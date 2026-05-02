import { createClient } from '@supabase/supabase-js';
import { fetchStockImageAlternatives } from './ai-editorial-logic';

const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';

export type ImageAlternativesEnv = {
  supabaseUrl: string;
  serviceKey: string;
  anonKey?: string;
  unsplashAccessKey?: string;
  pexelsApiKey?: string;
};

export type ImageAlternativesResult =
  | { ok: true; urls: string[] }
  | { ok: false; status: number; error: string };

export async function runImageAlternativesSearch(
  jwt: string,
  env: ImageAlternativesEnv,
  query: string,
): Promise<ImageAlternativesResult> {
  const url = env.supabaseUrl?.trim();
  const serviceKey = env.serviceKey?.trim();
  const anonKey = env.anonKey?.trim() ?? '';
  const authKey = serviceKey || anonKey;
  if (!url || !authKey) {
    return { ok: false, status: 500, error: 'Supabase URL veya anahtar eksik.' };
  }
  if (!jwt?.trim()) {
    return { ok: false, status: 401, error: 'Yetkisiz' };
  }
  if (!env.unsplashAccessKey?.trim() && !env.pexelsApiKey?.trim()) {
    return {
      ok: false,
      status: 503,
      error: 'UNSPLASH_ACCESS_KEY veya PEXELS_API_KEY tanımlı değil; stok görsel API çağrısı yapılamıyor.',
    };
  }

  const admin = createClient(url, authKey, { auth: { persistSession: false } });
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt.trim());
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Oturum geçersiz' };
  }

  const emailOk = userData.user.email?.trim().toLowerCase() === TRUSTED_ADMIN_EMAIL;
  if (!emailOk && serviceKey) {
    const { data: profile, error: profErr } = await admin
      .from('users')
      .select('id, is_admin')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (profErr || !profile?.is_admin) {
      return { ok: false, status: 403, error: 'Yalnızca admin' };
    }
  }

  const q = query.trim().slice(0, 160);
  if (q.length < 2) {
    return { ok: false, status: 400, error: 'Arama metni en az 2 karakter olmalı.' };
  }

  const urls = await fetchStockImageAlternatives(q, {
    unsplashAccessKey: env.unsplashAccessKey,
    pexelsApiKey: env.pexelsApiKey,
  }, 6);

  if (!urls.length) {
    return {
      ok: false,
      status: 502,
      error: 'Stok API yanıt vermedi veya sonuç dönmedi (anahtar kotası / ağ).',
    };
  }

  return { ok: true, urls };
}
