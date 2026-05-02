import { q, logApiError, rpc } from './client';
import type { News, VoteCounts, VoteOption } from '../types';

const SOURCE = 'news';

/** İsteğe bağlı: yalnızca aynı `id` mükerrerini at (PostgREST çift satır ihtimali). */
export function dedupeNewsById(rows: News[]): News[] {
  const seen = new Set<string>();
  const out: News[] = [];
  for (const r of rows) {
    const id = String(r.id ?? '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(r);
  }
  return out;
}

/** Veritabanı `fetch_news_feed_strict` ile uyum: önce published_at, sonra created_at, id. */
export function sortNewsStrict(rows: News[]): News[] {
  return [...rows].sort((a, b) => {
    const pa = new Date(a.published_at).getTime();
    const pb = new Date(b.published_at).getTime();
    if (pb !== pa) return pb - pa;
    const ta = new Date(a.created_at).getTime();
    const tb = new Date(b.created_at).getTime();
    if (tb !== ta) return tb - ta;
    return String(b.id).localeCompare(String(a.id));
  });
}

export async function fetchNewsFeed(category?: string, limit = 20): Promise<News[]> {
  try {
    const cap = Math.min(Math.max(limit, 200), 5000);
    const { data: rpcData, error: rpcErr } = await q.rpc('fetch_news_feed_strict', {
      p_limit: cap,
      p_category: category ?? null,
    });
    if (!rpcErr && rpcData) {
      return sortNewsStrict(dedupeNewsById((rpcData as News[]) ?? []));
    }

    const pageSize = Math.max(limit, 200);
    let from = 0;
    let keepGoing = true;
    const rows: News[] = [];

    while (keepGoing) {
      let query = q
        .from('news')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + pageSize - 1);
      if (category) query = query.eq('category', category);
      const { data, error } = await query;
      if (error) throw error;
      const chunk = (data ?? []) as News[];
      rows.push(...chunk);
      if (chunk.length < pageSize || rows.length >= 5000) keepGoing = false;
      from += pageSize;
    }

    return sortNewsStrict(dedupeNewsById(rows));
  } catch (e) {
    logApiError(`${SOURCE}.fetchNewsFeed`, e);
    throw e;
  }
}

export async function fetchBreakingNews(): Promise<News[]> {
  try {
    const { data: rpcData, error: rpcErr } = await q.rpc('fetch_news_breaking_strict', { p_limit: 8 });
    if (!rpcErr && rpcData) {
      return sortNewsStrict(dedupeNewsById((rpcData as News[]) ?? [])).slice(0, 5);
    }
    const { data, error } = await q
      .from('news')
      .select('*')
      .eq('is_breaking', true)
      .order('published_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(8);
    if (error) throw error;
    return sortNewsStrict(dedupeNewsById((data ?? []) as News[])).slice(0, 5);
  } catch (e) {
    logApiError(`${SOURCE}.fetchBreakingNews`, e);
    throw e;
  }
}

export async function fetchTrendingNews(limit = 20): Promise<News[]> {
  try {
    const cap = Math.min(Math.max(limit, 10), 200);
    const { data: rpcData, error: rpcErr } = await q.rpc('fetch_news_trending_strict', { p_limit: cap });
    if (!rpcErr && rpcData) {
      return sortNewsStrict(dedupeNewsById((rpcData as News[]) ?? []));
    }
    const { data, error } = await q
      .from('news')
      .select('*')
      .order('reader_count', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return sortNewsStrict(dedupeNewsById((data ?? []) as News[]));
  } catch (e) {
    logApiError(`${SOURCE}.fetchTrendingNews`, e);
    throw e;
  }
}

export async function fetchNewsById(id: string): Promise<News> {
  try {
    const { data, error } = await q.from('news').select('*').eq('id', id).single();
    if (error) throw error;
    return data as News;
  } catch (e) {
    logApiError(`${SOURCE}.fetchNewsById`, e);
    throw e;
  }
}

export async function fetchVotesForNews(newsId: string): Promise<VoteCounts> {
  try {
    const { data, error } = await q.from('votes').select('option').eq('news_id', newsId);
    if (error) throw error;
    const rows: { option: string }[] = data ?? [];
    return {
      a: rows.filter((v) => v.option === 'a').length,
      b: rows.filter((v) => v.option === 'b').length,
    };
  } catch (e) {
    logApiError(`${SOURCE}.fetchVotesForNews`, e);
    throw e;
  }
}

export async function castVote(newsId: string, userId: string, option: VoteOption): Promise<void> {
  try {
    const { error } = await q.from('votes').insert({ news_id: newsId, user_id: userId, option });
    if (error) throw error;
    await rpc('add_user_points', { p_user_id: userId, p_action: 'vote', p_points: 2 });
  } catch (e) {
    logApiError(`${SOURCE}.castVote`, e);
    throw e;
  }
}

export async function incrementReaderCount(newsId: string): Promise<void> {
  try {
    await rpc('increment_reader_count', { news_id: newsId });
  } catch (e) {
    logApiError(`${SOURCE}.incrementReaderCount`, e);
  }
}

export async function decrementReaderCount(newsId: string): Promise<void> {
  try {
    await rpc('decrement_reader_count', { news_id: newsId });
  } catch (e) {
    logApiError(`${SOURCE}.decrementReaderCount`, e);
  }
}
