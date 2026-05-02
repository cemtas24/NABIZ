import { q, logApiError } from './client';

const SOURCE = 'drafts';

type DraftRow = Record<string, unknown>;

function toMillis(v: unknown): number {
  const iso = typeof v === 'string' ? v.trim() : '';
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function pickPublishedAt(row: DraftRow): number {
  const direct = toMillis(row.published_at);
  if (direct > 0) return direct;
  const raw = typeof row.raw_input === 'string' ? row.raw_input : '';
  const parsed = raw.match(/Tarih:\s*([^\n]+)/i)?.[1] ?? '';
  return toMillis(parsed);
}

function sortDraftsChronologically(rows: DraftRow[]): DraftRow[] {
  return [...rows].sort((a, b) => {
    const bp = pickPublishedAt(b);
    const ap = pickPublishedAt(a);
    if (bp !== ap) return bp - ap;
    const bid = String(b.id ?? '');
    const aid = String(a.id ?? '');
    return bid.localeCompare(aid);
  });
}

export async function fetchDrafts(limit = 300): Promise<DraftRow[]> {
  try {
    const cap = Math.min(Math.max(limit, 50), 500);
    const { data: rpcData, error: rpcErr } = await q.rpc('fetch_news_drafts_strict', { p_limit: cap });
    if (!rpcErr && rpcData) {
      return sortDraftsChronologically((rpcData as DraftRow[]) ?? []);
    }
    const { data, error } = await q
      .from('news_drafts')
      .select('*')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);
    if (error) {
      const text = String(error.message ?? '').toLowerCase();
      const missingPublishedAt =
        text.includes('published_at') || text.includes('schema cache') || text.includes('column');
      if (!missingPublishedAt) throw error;
      const fb = await q
        .from('news_drafts')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(limit);
      if (fb.error) throw fb.error;
      return sortDraftsChronologically((fb.data ?? []) as DraftRow[]);
    }
    return sortDraftsChronologically((data ?? []) as DraftRow[]);
  } catch (e) {
    logApiError(`${SOURCE}.fetchDrafts`, e);
    throw e;
  }
}
