import { createClient } from '@supabase/supabase-js';
import { assertPanelAdminJwt } from './delete-question-logic';

export type CleanupEnv = {
  supabaseUrl: string;
  serviceKey: string;
  cronSecret?: string;
};

export type CleanupResult =
  | { ok: true; deleted: number }
  | { ok: false; status: number; error: string };

function isCronAuthorized(authHeader: string, cronSecret?: string): boolean {
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return Boolean(cronSecret?.trim() && bearer && bearer === cronSecret.trim());
}

/** İstanbul takviminde «dün 18:00» anının UTC ISO eşdeğeri (TR sabit UTC+3). */
function istanbulYesterday1800IsoUtc(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(new Date()).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  const y = Number(parts.year);
  const m = Number(parts.month);
  const d = Number(parts.day);
  const base = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
  base.setUTCDate(base.getUTCDate() - 1);
  const yy = base.getUTCFullYear();
  const mm = base.getUTCMonth() + 1;
  const dd = base.getUTCDate();
  return new Date(Date.UTC(yy, mm - 1, dd, 15, 0, 0, 0)).toISOString();
}

export async function cleanupOldNewsDrafts(
  authHeader: string,
  jwt: string,
  env: CleanupEnv,
  keepHours = 24,
  mode: 'hours' | 'today' | 'sweep_1800' = 'today',
): Promise<CleanupResult> {
  if (!env.supabaseUrl?.trim() || !env.serviceKey?.trim()) {
    return { ok: false, status: 500, error: 'Supabase service env eksik.' };
  }
  const admin = createClient(env.supabaseUrl.trim(), env.serviceKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  if (!isCronAuthorized(authHeader, env.cronSecret)) {
    const gate = await assertPanelAdminJwt(admin, jwt);
    if (!gate.ok) return { ok: false, status: gate.status, error: gate.error };
  }

  const cutoff = (() => {
    if (mode === 'today') return new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    if (mode === 'sweep_1800') return istanbulYesterday1800IsoUtc();
    return new Date(Date.now() - Math.max(1, keepHours) * 60 * 60 * 1000).toISOString();
  })();
  const draftsQ = await admin.from('news_drafts').delete({ count: 'exact' }).lt('created_at', cutoff);
  if (draftsQ.error) {
    return { ok: false, status: 500, error: draftsQ.error.message };
  }
  const socialQ = await admin.from('social_media_contents').delete({ count: 'exact' }).lt('created_at', cutoff);
  if (socialQ.error && socialQ.error.code !== '42P01') {
    return { ok: false, status: 500, error: socialQ.error.message };
  }
  return { ok: true, deleted: (draftsQ.count ?? 0) + (socialQ.count ?? 0) };
}
