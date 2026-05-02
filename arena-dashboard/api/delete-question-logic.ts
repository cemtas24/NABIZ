import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';

export type DeleteQuestionEnv = {
  supabaseUrl: string;
  serviceKey: string;
};

export type DeleteQuestionResult =
  | { ok: true; deletedId: string }
  | { ok: false; status: number; error: string };

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function makeServiceClient(supabaseUrl: string, serviceKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/** JWT + service client ile panel admini doğrula (sil/ekle API’leri ortak). */
export async function assertPanelAdminJwt(
  admin: SupabaseClient,
  jwt: string,
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!jwt?.trim()) {
    return { ok: false, status: 401, error: 'Yetkisiz' };
  }
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Oturum geçersiz' };
  }
  const emailOk = userData.user.email?.trim().toLowerCase() === TRUSTED_ADMIN_EMAIL;
  if (!emailOk) {
    const { data: profile, error: profErr } = await admin
      .from('users')
      .select('id, is_admin')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (profErr || !profile?.is_admin) {
      return { ok: false, status: 403, error: 'Yalnızca admin' };
    }
  }
  return { ok: true, userId: userData.user.id };
}

export async function deleteQuestionById(
  jwt: string,
  questionId: string,
  env: DeleteQuestionEnv,
): Promise<DeleteQuestionResult> {
  const { supabaseUrl, serviceKey } = env;
  if (!supabaseUrl?.trim()) {
    console.error('[delete-question-logic.ts] supabaseUrl boş — env SUPABASE_URL / VITE_SUPABASE_URL eksik.');
    return { ok: false, status: 500, error: 'Sunucu Supabase URL eksik.' };
  }
  if (!serviceKey?.trim()) {
    console.error(
      '[delete-question-logic.ts] serviceKey (SUPABASE_SERVICE_ROLE_KEY) boş — Vite middleware veya Vercel handler anahtarı deleteQuestionById çağrısına iletmedi.',
    );
    return {
      ok: false,
      status: 500,
      error:
        'SUPABASE_SERVICE_ROLE_KEY silme motoruna iletilmedi. Geliştirici terminalinde delete-question-logic.ts log satırına bakın.',
    };
  }
  const id = questionId.trim();
  if (!isUuid(id)) {
    return { ok: false, status: 400, error: 'Geçersiz soru kimliği.' };
  }

  const admin = makeServiceClient(supabaseUrl, serviceKey);
  const gate = await assertPanelAdminJwt(admin, jwt);
  if (!gate.ok) {
    return { ok: false, status: gate.status, error: gate.error };
  }

  const { error: rpcErr } = await admin.rpc('admin_delete_question', { p_question_id: id });
  if (rpcErr) {
    const hint =
      rpcErr.message?.includes('admin_delete_question') || rpcErr.code === '42883'
        ? ' Supabase’de 016 migrasyonunu uygulayın (admin_delete_question RPC).'
        : '';
    return { ok: false, status: 500, error: `${rpcErr.message}${hint}` };
  }

  const { data: ghost } = await admin.from('questions').select('id').eq('id', id).maybeSingle();
  if (ghost) {
    return { ok: false, status: 500, error: 'Soru silinemedi (RPC sonrası satır hâlâ var).' };
  }
  return { ok: true, deletedId: id };
}
