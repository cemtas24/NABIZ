import { createClient } from '@supabase/supabase-js';

const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';

export type ModerateCommentsEnv = {
  supabaseUrl: string;
  serviceKey: string;
};

export type ModerateCommentsResult =
  | { ok: true; affected: number }
  | { ok: false; status: number; error: string };

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

async function assertAdmin(
  admin: ReturnType<typeof createClient>,
  jwt: string,
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Oturum geçersiz' };
  }
  const emailOk = userData.user.email?.trim().toLowerCase() === TRUSTED_ADMIN_EMAIL;
  if (emailOk) {
    return { ok: true, userId: userData.user.id };
  }
  const { data: profile, error: profErr } = await admin
    .from('users')
    .select('id, is_admin')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profErr || !profile?.is_admin) {
    return { ok: false, status: 403, error: 'Yalnızca admin' };
  }
  return { ok: true, userId: userData.user.id };
}

export async function moderateQuestionComments(
  jwt: string,
  body: { action: 'delete' | 'spam_true' | 'spam_false'; ids: string[] },
  env: ModerateCommentsEnv,
): Promise<ModerateCommentsResult> {
  const { supabaseUrl, serviceKey } = env;
  if (!supabaseUrl?.trim() || !serviceKey?.trim()) {
    return { ok: false, status: 500, error: 'Sunucu Supabase yapılandırması eksik.' };
  }
  if (!jwt?.trim()) {
    return { ok: false, status: 401, error: 'Yetkisiz' };
  }

  const ids = (body.ids ?? []).map((x) => String(x).trim()).filter(isUuid);
  if (!ids.length) {
    return { ok: false, status: 400, error: 'En az bir geçerli yorum kimliği gerekli.' };
  }
  if (!['delete', 'spam_true', 'spam_false'].includes(body.action)) {
    return { ok: false, status: 400, error: 'Geçersiz işlem.' };
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const gate = await assertAdmin(admin, jwt);
  if (!gate.ok) return gate;

  const now = new Date().toISOString();

  try {
    if (body.action === 'delete') {
      const { error } = await admin.from('question_comments').delete().in('id', ids);
      if (error) return { ok: false, status: 500, error: error.message };
      return { ok: true, affected: ids.length };
    }

    const isSpam = body.action === 'spam_true';
    const { error } = await admin
      .from('question_comments')
      .update({
        is_spam: isSpam,
        spam_marked_at: isSpam ? now : null,
        spam_marked_by: isSpam ? gate.userId : null,
      })
      .in('id', ids);
    if (error) return { ok: false, status: 500, error: error.message };
    return { ok: true, affected: ids.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Beklenmeyen hata';
    return { ok: false, status: 500, error: msg };
  }
}
