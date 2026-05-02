import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertPanelAdminJwt } from './delete-question-logic';

export type PublishNewsEnv = {
  supabaseUrl: string;
  serviceKey: string;
};

export type PublishNewsInput = {
  draftId: string;
  /** Taslakta kayıtlı yayın satırı; yoksa veya geçersizse insert / mükerrer güncelleme. */
  publishedNewsId?: string | null;
  /** Erişim token süresi dolmuşsa server-side refresh denemesi için. */
  refreshToken?: string | null;
  news: {
    title: string;
    summary: string | null;
    content: string;
    category: string;
    image_url: string | null;
    is_breaking: boolean;
    show_polling: boolean;
    published_at: string;
    source_url?: string | null;
    /** Supabase `news.app_summary` — RPC yolu doldurur; insert yedeğinde taslaktan eklenir. */
    app_summary?: string | null;
    social_headline?: string | null;
  };
};

export type PublishNewsResult =
  | { ok: true; newsId: string; draftLinked: boolean }
  | { ok: false; status: number; error: string };

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function makeServiceClient(supabaseUrl: string, serviceKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function normalizeDedup(value?: string | null): string {
  return (value ?? '').trim().toLocaleLowerCase('tr-TR');
}

export async function publishNewsDirect(
  jwt: string,
  env: PublishNewsEnv,
  input: PublishNewsInput,
): Promise<PublishNewsResult> {
  const url = env.supabaseUrl?.trim();
  const key = env.serviceKey?.trim();
  if (!url || !key) {
    return { ok: false, status: 500, error: 'Supabase service env eksik.' };
  }
  const admin = makeServiceClient(url, key);
  let accessJwt = (jwt ?? '').trim();
  const gate = await assertPanelAdminJwt(admin, accessJwt);
  if (!gate.ok) {
    const rt = String(input.refreshToken ?? '').trim();
    if (rt) {
      const { data: refreshed, error: refreshErr } = await admin.auth.refreshSession({ refresh_token: rt });
      const nextJwt = refreshed.session?.access_token?.trim() ?? '';
      if (!refreshErr && nextJwt) {
        accessJwt = nextJwt;
        const gate2 = await assertPanelAdminJwt(admin, accessJwt);
        if (!gate2.ok) {
          return { ok: false, status: gate2.status, error: gate2.error };
        }
      } else {
        return { ok: false, status: 401, error: 'Oturum yenilenemedi; lütfen tekrar giriş yapın.' };
      }
    } else {
      return { ok: false, status: gate.status, error: gate.error };
    }
  }

  const draftId = input.draftId.trim();
  if (!isUuid(draftId)) {
    return { ok: false, status: 400, error: 'Geçersiz taslak kimliği.' };
  }

  const svc = admin;
  const newsRow = { ...input.news };
  if (newsRow.source_url != null && String(newsRow.source_url).trim() === '') {
    delete (newsRow as { source_url?: string }).source_url;
  }

  type DraftPeek = {
    social_media_url?: string | null;
    app_summary?: string | null;
    social_headline?: string | null;
    editorial_title?: string | null;
    editorial_summary?: string | null;
    editorial_body?: string | null;
    image_url?: string | null;
    source_url?: string | null;
  };
  const { data: draftPeek } = await svc.from('news_drafts').select('*').eq('id', draftId).maybeSingle();
  const d = (draftPeek ?? {}) as DraftPeek;
  const draftSocialUrl = String(d.social_media_url ?? '').trim();

  const appFromInput = String((newsRow as { app_summary?: string | null }).app_summary ?? '').trim();
  const socFromInput = String((newsRow as { social_headline?: string | null }).social_headline ?? '').trim();
  const appFromDraft = String(d.app_summary ?? '').trim();
  const socFromDraft = String(d.social_headline ?? '').trim();
  const finalApp = appFromInput || appFromDraft;
  const finalSoc = socFromInput || socFromDraft;
  const rowToPublish = {
    ...newsRow,
    ...(finalApp ? { app_summary: finalApp } : {}),
    ...(finalSoc ? { social_headline: finalSoc } : {}),
  };

  let newsId: string | null = (input.publishedNewsId ?? '').trim() || null;
  if (newsId && !isUuid(newsId)) {
    newsId = null;
  }

  const findExistingNewsId = async (): Promise<string | null> => {
    const { data, error } = await svc
      .from('news')
      .select('id,title,source_url')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1500);
    if (error || !data?.length) return null;
    const byTitle = normalizeDedup(rowToPublish.title);
    const byUrl = normalizeDedup(rowToPublish.source_url ?? null);
    const found = (data as { id: string; title?: string | null; source_url?: string | null }[]).find((row) => {
      const sameTitle = byTitle && normalizeDedup(row.title) === byTitle;
      const sameUrl = byUrl && normalizeDedup(row.source_url) === byUrl;
      return sameTitle || sameUrl;
    });
    return found?.id ?? null;
  };

  if (!newsId) {
    const { data: atomicRow, error: atomicErr } = await svc.rpc('publish_news_from_draft_atomic', {
      p_draft_id: draftId,
      p_title: rowToPublish.title,
      p_summary: rowToPublish.summary,
      p_content: rowToPublish.content,
      p_category: rowToPublish.category,
      p_image_url: rowToPublish.image_url,
      p_is_breaking: rowToPublish.is_breaking,
      p_show_polling: rowToPublish.show_polling,
      p_published_at: rowToPublish.published_at,
      p_source_url: rowToPublish.source_url ?? null,
    });
    if (!atomicErr) {
      const row = (Array.isArray(atomicRow) ? atomicRow[0] : atomicRow) as { news_id?: string } | null;
      if (row?.news_id && isUuid(row.news_id)) {
        return { ok: true, newsId: row.news_id, draftLinked: true };
      }
    }
    if (atomicErr) {
      const msg = String(atomicErr.message ?? '');
      if (/column|does not exist|42703|42883/i.test(msg)) {
        return { ok: false, status: 500, error: `Yayın RPC şema hatası: ${msg}` };
      }
    }
  }

  if (newsId) {
    const { data: upd, error: upErr } = await svc.from('news').update(rowToPublish).eq('id', newsId).select('id').maybeSingle();
    if (upErr) {
      return { ok: false, status: 400, error: upErr.message };
    }
    if (!upd?.id) {
      newsId = null;
    }
  }

  if (!newsId) {
    const { data: inserted, error: insErr } = await svc.from('news').insert(rowToPublish).select('id').maybeSingle();
    if (!insErr && inserted?.id) {
      newsId = inserted.id as string;
    } else {
      const dup =
        (insErr as { code?: string } | null)?.code === '23505' ||
        String(insErr?.message ?? '').toLowerCase().includes('duplicate');
      if (dup) {
        const fallbackId = await findExistingNewsId();
        if (!fallbackId) {
          return { ok: false, status: 409, error: 'Yayın mükerrer; eşleşen satır bulunamadı.' };
        }
        const { error: up2 } = await svc.from('news').update(rowToPublish).eq('id', fallbackId);
        if (up2) {
          return { ok: false, status: 400, error: up2.message };
        }
        newsId = fallbackId;
      } else {
        return { ok: false, status: 400, error: insErr?.message ?? 'Yayın insert başarısız.' };
      }
    }
  }

  if (!newsId) {
    return { ok: false, status: 500, error: 'Yayın kimliği üretilemedi.' };
  }

  // Optional mirror tablo; hata ana yayını iptal etmez.
  try {
    await svc.from('published_news').upsert(
      {
        id: newsId,
        title: rowToPublish.title,
        summary: rowToPublish.summary,
        content: rowToPublish.content,
        category: rowToPublish.category,
        image_url: rowToPublish.image_url,
        is_breaking: rowToPublish.is_breaking,
        show_polling: rowToPublish.show_polling,
        published_at: rowToPublish.published_at,
        source_url: rowToPublish.source_url ?? null,
      },
      { onConflict: 'id' },
    );
  } catch {
    /* published_news tablosu yok veya erişilemiyor */
  }

  const { error: draftErr } = await svc
    .from('news_drafts')
    .delete()
    .eq('id', draftId);

  const socialUrl = draftSocialUrl;
  if (socialUrl) {
    await svc
      .from('social_media_contents')
      .update({ news_id: newsId })
      .eq('image_url', socialUrl);
  }

  const socTitle =
    finalSoc ||
    String(newsRow.title ?? '').trim() ||
    String(d.editorial_title ?? '').trim() ||
    'Nabız';
  const socSum =
    finalApp ||
    String(rowToPublish.summary ?? '').trim() ||
    String(d.editorial_summary ?? '').trim() ||
    String(newsRow.content ?? '').slice(0, 600) ||
    'Özet';
  const socImg = String(rowToPublish.image_url ?? d.image_url ?? '').trim() || null;
  const socSrc = String(rowToPublish.source_url ?? d.source_url ?? '').trim() || null;
  try {
    const { data: linked } = await svc
      .from('social_media_contents')
      .select('id')
      .eq('news_id', newsId)
      .limit(1)
      .maybeSingle();
    if (!linked?.id) {
      await svc.from('social_media_contents').insert({
        news_id: newsId,
        title: socTitle,
        summary: socSum.slice(0, 2000),
        image_url: socImg,
        source_url: socSrc,
        platform_targets: ['x', 'instagram', 'tiktok'],
      });
    }
  } catch {
    /* şema varyantı */
  }

  if (draftErr) {
    return {
      ok: true,
      newsId,
      draftLinked: false,
    };
  }

  return { ok: true, newsId, draftLinked: true };
}
