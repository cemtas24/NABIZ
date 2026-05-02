import { supabase } from './supabase';

const EXPIRY_BUFFER_SEC = 120;

export type FreshPanelSession = {
  accessToken: string;
  refreshToken: string | null;
};

/**
 * Panel API çağrılarından önce: geçerli access + refresh döndürür.
 * `force`: true ise (ör. Yayınla) sessizce bir kez refreshSession dener; böylece Authorization başlığı her zaman güncel JWT taşır.
 */
export async function ensureFreshPanelSession(options?: { force?: boolean }): Promise<FreshPanelSession | null> {
  const force = Boolean(options?.force);
  let { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) return null;

  let session = data.session;
  const now = Math.floor(Date.now() / 1000);
  const exp = session.expires_at ?? 0;
  const nearExpiry = exp === 0 || exp <= now + EXPIRY_BUFFER_SEC;

  if (force || nearExpiry) {
    const rt = session.refresh_token;
    let refreshed = false;
    if (rt) {
      const { data: ref, error: re } = await supabase.auth.refreshSession({ refresh_token: rt });
      if (!re && ref.session) {
        session = ref.session;
        refreshed = true;
      }
    }
    if (!refreshed) {
      const { data: ref2, error: re2 } = await supabase.auth.refreshSession();
      if (!re2 && ref2.session) session = ref2.session;
    }
    if (force || nearExpiry) {
      const snap = await supabase.auth.getSession();
      if (!snap.error && snap.data.session) session = snap.data.session;
    }
  }

  const accessToken = session.access_token?.trim() ?? '';
  if (!accessToken) return null;
  return { accessToken, refreshToken: session.refresh_token ?? null };
}

export type PublishNewsRequestBody = {
  draftId: string;
  publishedNewsId: string | null;
  news: Record<string, unknown>;
};

/** Yayın API: önce oturumu sessizce tazeler, ardından güncel Bearer + refreshToken ile POST eder. */
export async function publishNewsWithFreshSession(body: PublishNewsRequestBody): Promise<Response> {
  const fresh = await ensureFreshPanelSession({ force: true });
  if (!fresh) {
    return new Response(JSON.stringify({ ok: false, error: 'Oturum bulunamadı; yeniden giriş yapın.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  let res = await fetch('/api/publish-news', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${fresh.accessToken}`,
    },
    body: JSON.stringify({
      ...body,
      refreshToken: fresh.refreshToken,
    }),
  });
  if (res.status !== 401) return res;
  const freshRetry = await ensureFreshPanelSession({ force: true });
  if (!freshRetry?.accessToken) return res;
  res = await fetch('/api/publish-news', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${freshRetry.accessToken}`,
    },
    body: JSON.stringify({
      ...body,
      refreshToken: freshRetry.refreshToken,
    }),
  });
  return res;
}
