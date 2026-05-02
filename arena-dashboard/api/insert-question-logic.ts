import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertPanelAdminJwt } from './delete-question-logic';

export type InsertQuestionEnv = {
  supabaseUrl: string;
  serviceKey: string;
};

export type InsertQuestionPayload = {
  text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  type: 'nabiz' | 'arena';
  category: string;
};

export type InsertQuestionResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string };

function makeServiceClient(supabaseUrl: string, serviceKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function insertQuestionByJwt(
  jwt: string,
  payload: InsertQuestionPayload,
  env: InsertQuestionEnv,
): Promise<InsertQuestionResult> {
  const { supabaseUrl, serviceKey } = env;
  if (!supabaseUrl?.trim()) {
    return { ok: false, status: 500, error: 'Sunucu Supabase URL eksik.' };
  }
  if (!serviceKey?.trim()) {
    console.error('[insert-question-logic.ts] SUPABASE_SERVICE_ROLE_KEY boş.');
    return {
      ok: false,
      status: 500,
      error:
        'SUPABASE_SERVICE_ROLE_KEY soru ekleme motoruna iletilmedi. .env ve Vercel ortam değişkenlerini kontrol edin.',
    };
  }
  const q = payload.text?.trim() ?? '';
  const a = payload.option_a?.trim() ?? '';
  const b = payload.option_b?.trim() ?? '';
  const c = payload.option_c?.trim() ?? '';
  const typ = payload.type === 'arena' ? 'arena' : 'nabiz';
  if (!q || !a || !b) {
    return { ok: false, status: 400, error: 'Metin ve A/B şıkları zorunlu.' };
  }
  if (typ === 'nabiz' && !c) {
    return { ok: false, status: 400, error: 'Nabız için üçüncü şık (C) zorunlu.' };
  }

  const admin = makeServiceClient(supabaseUrl, serviceKey);
  const gate = await assertPanelAdminJwt(admin, jwt);
  if (!gate.ok) {
    return { ok: false, status: gate.status, error: gate.error };
  }

  const { data, error } = await admin.rpc('admin_insert_question', {
    p_text: q,
    p_option_a: a,
    p_option_b: b,
    p_option_c: typ === 'arena' ? '' : c,
    p_type: typ,
    p_category: payload.category?.trim() || 'gundem',
  });
  if (error) {
    const hint =
      error.message?.includes('admin_insert_question') || error.code === '42883'
        ? ' Supabase’de 019 migrasyonunu uygulayın (admin_insert_question).'
        : '';
    return { ok: false, status: 500, error: `${error.message}${hint}` };
  }
  const id = typeof data === 'string' ? data : null;
  if (!id) {
    return { ok: false, status: 500, error: 'RPC yanıtı beklenen UUID değil.' };
  }
  return { ok: true, id };
}
