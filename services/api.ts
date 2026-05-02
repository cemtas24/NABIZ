import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { q } from '../api/client';
import {
  fetchMarketSnapshot as fetchMarketSnapshotEngine,
  type FinancePayload,
  type MarketAsset,
  type OhlcBar,
  type TickerItem,
} from './marketApi';

const DEFAULT_CACHE_MS = 5 * 60 * 1000;
const FOOTBALL_CACHE_MS = 4 * 60 * 1000;
const STORAGE_PREFIX = '@svc:';
const FOOTBALL_SEASONS = [2026, 2025] as const;

const FOOTBALL_BASE = 'https://v3.football.api-sports.io';

const extra = Constants.expoConfig?.extra as { apiFootballKey?: string } | undefined;
const FOOTBALL_KEY = (process.env.EXPO_PUBLIC_API_FOOTBALL_KEY ?? extra?.apiFootballKey ?? '').trim();

export type SportsMatch = {
  id: string;
  home: string;
  away: string;
  score: string;
  minute: string;
  dateLabel: string;
  timeLabel: string;
  weekLabel?: string;
  status: 'live' | 'scheduled' | 'finished';
  /** Sıralama / filtre için (ms epoch). */
  kickoffAt?: number;
};

export type SportsStanding = {
  id: string;
  rank: number;
  team: string;
  logo: string | null;
  played: number;
  pts: number;
};

export type SportsDashboardPayload = {
  league: string;
  round?: string;
  fixtures: SportsMatch[];
  standings: SportsStanding[];
};

export type { FinancePayload, MarketAsset, OhlcBar, TickerItem, MarketInstrumentMeta } from './marketApi';
export { getMarketInstrumentCatalog } from './marketApi';

export type SportsPayload = { homeTeam: string; awayTeam: string; score: string };

export type WeeklyFixtureParams = {
  leagueId: number;
  leagueName: string;
  season: number;
  round: string;
  matches: SportsMatch[];
};

type CacheEnvelope<T> = { savedAt: number; payload: T };

type MatchRow = SportsMatch & { statusCode: string; kickoffTs: number };

export const FOOTBALL_LEAGUES = [
  { key: 'Süper Lig' as const, id: 203 },
  { key: 'Premier Lig' as const, id: 39 },
  { key: 'La Liga' as const, id: 140 },
  { key: 'Serie A' as const, id: 135 },
  { key: 'Bundesliga' as const, id: 78 },
  { key: 'Ligue 1' as const, id: 61 },
  { key: 'UEFA Şampiyonlar Ligi' as const, id: 2 },
  { key: 'UEFA Avrupa Ligi' as const, id: 3 },
  { key: 'FIFA Dünya Kupası' as const, id: 1 },
];

export type FootballLeagueKey = (typeof FOOTBALL_LEAGUES)[number]['key'];

const LEAGUE_NAME_TO_ID: Record<string, { id: number; name: string }> = {
  'Süper Lig': { id: 203, name: 'Süper Lig' },
  'Premier Lig': { id: 39, name: 'Premier Lig' },
  'La Liga': { id: 140, name: 'La Liga' },
  'Serie A': { id: 135, name: 'Serie A' },
  'Bundesliga': { id: 78, name: 'Bundesliga' },
  'Ligue 1': { id: 61, name: 'Ligue 1' },
  'UEFA Şampiyonlar Ligi': { id: 2, name: 'UEFA Şampiyonlar Ligi' },
  'UEFA Avrupa Ligi': { id: 3, name: 'UEFA Avrupa Ligi' },
  'FIFA Dünya Kupası': { id: 1, name: 'FIFA Dünya Kupası' },
};

function uniqueSeasons(input: number[]): number[] {
  const s = new Set<number>();
  for (const y of input) {
    if (Number.isFinite(y) && y > 2000) s.add(y);
  }
  return [...s].sort((a, b) => b - a);
}

async function fetchSeasonCandidates(leagueId: number): Promise<number[]> {
  const base = [...FOOTBALL_SEASONS];
  if (!FOOTBALL_KEY) return base;
  try {
    const j = await fetchJson<{
      response?: Array<{ seasons?: Array<{ year?: number; current?: boolean }> }>;
    }>(`${FOOTBALL_BASE}/leagues?id=${leagueId}`, { 'x-apisports-key': FOOTBALL_KEY });
    const seasons = j.response?.[0]?.seasons ?? [];
    const current = seasons.filter((s) => s.current).map((s) => Number(s.year ?? 0));
    const fresh = seasons
      .map((s) => Number(s.year ?? 0))
      .filter((y) => y >= 2023)
      .sort((a, b) => b - a)
      .slice(0, 3);
    return uniqueSeasons([...current, ...base, ...fresh]);
  } catch {
    return base;
  }
}

async function readCache<T>(key: string, ttlMs: number = DEFAULT_CACHE_MS): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const row = JSON.parse(raw) as CacheEnvelope<T>;
    if (!row || typeof row.savedAt !== 'number') return null;
    if (Date.now() - row.savedAt > ttlMs) return null;
    return row.payload;
  } catch {
    return null;
  }
}

async function writeCache<T>(key: string, payload: T): Promise<void> {
  try {
    const row: CacheEnvelope<T> = { savedAt: Date.now(), payload };
    await AsyncStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(row));
  } catch {}
}

async function withCache<T>(key: string, fetcher: () => Promise<T>, ttlMs: number = DEFAULT_CACHE_MS): Promise<T> {
  const hit = await readCache<T>(key, ttlMs);
  if (hit !== null) return hit;
  const payload = await fetcher();
  await writeCache(key, payload);
  return payload;
}

export async function clearInsightApiCaches(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const rm = keys.filter(
      (k) =>
        k.startsWith(`${STORAGE_PREFIX}wf:`) ||
        k.startsWith(`${STORAGE_PREFIX}market:`) ||
        k.startsWith(`${STORAGE_PREFIX}fb:dash:`),
    );
    if (rm.length) await AsyncStorage.multiRemove(rm);
  } catch {}
}

function weekBoundsIso(): { from: string; to: string; key: string } {
  const now = new Date();
  const dow = now.getDay();
  const toMonday = (dow + 6) % 7;
  const mon = new Date(now);
  mon.setDate(now.getDate() - toMonday);
  mon.setHours(0, 0, 0, 0);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(mon), to: fmt(sun), key: `${fmt(mon)}_${fmt(sun)}` };
}

async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 14_000);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

function fallbackFixtures(league: string): SportsDashboardPayload {
  return {
    league,
    round: undefined,
    fixtures: [],
    standings: [],
  };
}


function scoreLine(goals: { home?: number | null; away?: number | null } | undefined, status: string): string {
  if (status === 'NS' || status === 'TBD' || status === 'PST') return '–';
  const h = goals?.home ?? 0;
  const a = goals?.away ?? 0;
  return `${h} - ${a}`;
}

function minuteLabel(status: string, elapsed: number | null | undefined): string {
  if (status === 'FT' || status === 'AET' || status === 'PEN') return 'MS';
  if (status === 'NS' || status === 'TBD') return '—';
  if (typeof elapsed === 'number') return `${elapsed}'`;
  if (status === 'HT') return 'İY';
  if (status === 'LIVE' || status === '1H' || status === '2H') return typeof elapsed === 'number' ? `${elapsed}'` : 'CANLI';
  return status || '—';
}

function statusKind(status: string): 'live' | 'scheduled' | 'finished' {
  if (LIVE_SET.has(status)) return 'live';
  if (status === 'FT' || status === 'AET' || status === 'PEN') return 'finished';
  return 'scheduled';
}

function formatFixtureDateTime(iso: string | undefined): { dateLabel: string; timeLabel: string; ts: number } {
  if (!iso) return { dateLabel: '—', timeLabel: '—', ts: 0 };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { dateLabel: '—', timeLabel: '—', ts: 0 };
  const dateLabel = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short' }).format(d);
  const timeLabel = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(d);
  return { dateLabel, timeLabel, ts: d.getTime() };
}

const LIVE_SET = new Set(['LIVE', '1H', '2H', 'HT', 'ET', 'PEN']);

function tierStatus(st: string): number {
  if (LIVE_SET.has(st)) return 0;
  if (st === 'FT' || st === 'AET' || st === 'PEN') return 2;
  return 1;
}

function finalizeMatches(rows: MatchRow[]): SportsMatch[] {
  const sorted = [...rows].sort((a, b) => {
    const ta = tierStatus(a.statusCode);
    const tb = tierStatus(b.statusCode);
    if (ta !== tb) return ta - tb;
    if (ta === 2) return b.kickoffTs - a.kickoffTs;
    return a.kickoffTs - b.kickoffTs;
  });
  return sorted.map(({ statusCode: _s, kickoffTs, ...m }) => ({ ...m, kickoffAt: kickoffTs }));
}

function mapRowsToMatches(rows: unknown[]): SportsMatch[] {
  const raw: MatchRow[] = [];
  for (const row of rows) {
    const r = row as {
      fixture?: {
        id?: number;
        date?: string;
        status?: { short?: string; elapsed?: number };
      };
      teams?: { home?: { name?: string }; away?: { name?: string } };
      goals?: { home?: number | null; away?: number | null };
      league?: { round?: string };
    };
    const id = r.fixture?.id != null ? String(r.fixture.id) : `fx-${raw.length}`;
    const home = r.teams?.home?.name ?? '—';
    const away = r.teams?.away?.name ?? '—';
    const st = r.fixture?.status?.short ?? 'NS';
    const { dateLabel, timeLabel, ts } = formatFixtureDateTime(r.fixture?.date);
    const kind = statusKind(st);
    raw.push({
      id,
      home,
      away,
      score: scoreLine(r.goals, st),
      minute: minuteLabel(st, r.fixture?.status?.elapsed ?? null),
      dateLabel,
      timeLabel,
      weekLabel: r.league?.round ?? undefined,
      status: kind,
      statusCode: st,
      kickoffTs: ts,
    });
  }
  return finalizeMatches(raw);
}

async function fetchStandingsRows(leagueId: number, season: number): Promise<SportsStanding[]> {
  if (!FOOTBALL_KEY) return [];
  try {
    const j = await fetchJson<{
      response?: Array<{ league?: { standings?: Array<Array<Record<string, unknown>>> } }>;
    }>(`${FOOTBALL_BASE}/standings?league=${leagueId}&season=${season}`, { 'x-apisports-key': FOOTBALL_KEY });
    const table = j.response?.[0]?.league?.standings?.[0];
    if (!Array.isArray(table)) return [];
    return table.slice(0, 20).map((row, i) => {
      const team = row.team as { id?: number; name?: string; logo?: string } | undefined;
      return {
        id: String(team?.id ?? i),
        rank: typeof row.rank === 'number' ? row.rank : i + 1,
        team: team?.name ?? '—',
        logo: team?.logo ?? null,
        played: Number((row.all as { played?: number } | undefined)?.played ?? 0),
        pts: typeof row.points === 'number' ? row.points : 0,
      };
    });
  } catch {
    return [];
  }
}

function todayPlusIso(days: number): { from: string; to: string } {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(start), to: fmt(end) };
}

async function loadFootballDashboard(leagueId: number, leagueLabel: string): Promise<SportsDashboardPayload> {
  if (!FOOTBALL_KEY) return fallbackFixtures(leagueLabel);
  const { from, to } = weekBoundsIso();
  const win14 = todayPlusIso(14);
  const seasonCandidates = await fetchSeasonCandidates(leagueId);
  for (const season of seasonCandidates) {
    let rounds: string[] = [];
    try {
      const r = await fetchJson<{ response?: string[] }>(
        `${FOOTBALL_BASE}/fixtures/rounds?league=${leagueId}&season=${season}`,
        { 'x-apisports-key': FOOTBALL_KEY },
      );
      rounds = Array.isArray(r.response) ? r.response : [];
    } catch {}

    let fixtures: SportsMatch[] = [];
    let roundLabel = '';

    const loadFromResponse = (arr: unknown[]) => {
      if (!Array.isArray(arr) || !arr.length) return false;
      fixtures = mapRowsToMatches(arr);
      return fixtures.length > 0;
    };

    try {
      const upcoming = await fetchJson<{ response?: unknown[] }>(
        `${FOOTBALL_BASE}/fixtures?league=${leagueId}&season=${season}&next=40`,
        { 'x-apisports-key': FOOTBALL_KEY },
      );
      if (loadFromResponse(Array.isArray(upcoming.response) ? upcoming.response : [])) {
        roundLabel = 'Güncel maçlar';
      }
    } catch {}

    if (!fixtures.length) {
      try {
        const wk = await fetchJson<{ response?: unknown[] }>(
          `${FOOTBALL_BASE}/fixtures?league=${leagueId}&season=${season}&from=${from}&to=${to}`,
          { 'x-apisports-key': FOOTBALL_KEY },
        );
        if (loadFromResponse(Array.isArray(wk.response) ? wk.response : [])) {
          roundLabel = `${from} · ${to}`;
        }
      } catch {}
    }

    if (!fixtures.length) {
      try {
        const span = await fetchJson<{ response?: unknown[] }>(
          `${FOOTBALL_BASE}/fixtures?league=${leagueId}&season=${season}&from=${win14.from}&to=${win14.to}`,
          { 'x-apisports-key': FOOTBALL_KEY },
        );
        if (loadFromResponse(Array.isArray(span.response) ? span.response : [])) {
          roundLabel = `${win14.from} · ${win14.to}`;
        }
      } catch {}
    }

    if (!fixtures.length) {
      try {
        const past = await fetchJson<{ response?: unknown[] }>(
          `${FOOTBALL_BASE}/fixtures?league=${leagueId}&season=${season}&last=25`,
          { 'x-apisports-key': FOOTBALL_KEY },
        );
        if (loadFromResponse(Array.isArray(past.response) ? past.response : [])) {
          roundLabel = 'Son karşılaşmalar';
        }
      } catch {}
    }

    if (!fixtures.length && rounds.length) {
      const fromIdx = Math.max(0, rounds.length - 10);
      const now = Date.now();
      for (let i = rounds.length - 1; i >= fromIdx; i--) {
        const roundName = rounds[i];
        if (!roundName) continue;
        try {
          const enc = encodeURIComponent(roundName);
          const fx = await fetchJson<{ response?: unknown[] }>(
            `${FOOTBALL_BASE}/fixtures?league=${leagueId}&season=${season}&round=${enc}`,
            { 'x-apisports-key': FOOTBALL_KEY },
          );
          const arr = Array.isArray(fx.response) ? fx.response : [];
          if (!arr.length) continue;
          const mapped = mapRowsToMatches(arr);
          const hasRelevant = mapped.some(
            (m) =>
              m.status === 'live' ||
              (m.status === 'scheduled' && (m.kickoffAt ?? 0) > now - 36 * 3600 * 1000) ||
              (m.status === 'finished' && (m.kickoffAt ?? 0) > now - 5 * 86400000),
          );
          if (hasRelevant || i === fromIdx) {
            fixtures = mapped;
            roundLabel = roundName;
            break;
          }
        } catch {}
      }
    }

    const standings = await fetchStandingsRows(leagueId, season);
    if (fixtures.length || standings.length) {
      return { league: leagueLabel, round: roundLabel || undefined, fixtures, standings };
    }
  }

  return fallbackFixtures(leagueLabel);
}

async function fetchSportsFromLiveStats(leagueLabel: string): Promise<SportsDashboardPayload | null> {
  const meta = LEAGUE_NAME_TO_ID[leagueLabel] ?? LEAGUE_NAME_TO_ID['Süper Lig'];
  const keyById: Record<number, string> = { 203: 'sports_super_lig', 39: 'sports_premier_league', 140: 'sports_la_liga', 3: 'sports_europa_league' };
  const statKey = keyById[meta.id];
  if (!statKey) return null;
  try {
    const { data, error } = await q.from('live_stats').select('payload').eq('stat_key', statKey).maybeSingle();
    if (error || !data?.payload) return null;
    const payload = data.payload as {
      league?: string;
      standings?: Array<{ rank?: number; team?: string; logo?: string | null; played?: number; points?: number }>;
      fixtures?: Array<{ id?: number; home?: string; away?: string; score?: string; minute?: number; kickoff?: string; status?: string }>;
    };
    const standings: SportsStanding[] = (payload.standings ?? []).map((r, i) => ({
      id: String(i + 1),
      rank: Number(r.rank ?? i + 1),
      team: r.team ?? '—',
      logo: r.logo ?? null,
      played: Number(r.played ?? 0),
      pts: Number(r.points ?? 0),
    }));
    const fixtures: SportsMatch[] = (payload.fixtures ?? []).map((f, i) => {
      const dt = formatFixtureDateTime(f.kickoff);
      return {
        id: String(f.id ?? i),
        home: f.home ?? '—',
        away: f.away ?? '—',
        score: f.score ?? '–',
        minute: typeof f.minute === 'number' ? `${f.minute}'` : (f.status ?? '—'),
        dateLabel: dt.dateLabel,
        timeLabel: dt.timeLabel,
        status: LIVE_SET.has(String(f.status ?? '')) ? 'live' : ((String(f.status ?? '') === 'FT') ? 'finished' : 'scheduled'),
        kickoffAt: dt.ts,
      };
    });
    if (!standings.length && !fixtures.length) return null;
    return { league: payload.league ?? leagueLabel, round: undefined, standings, fixtures };
  } catch {
    return null;
  }
}

export async function fetchSportsDashboard(leagueLabel: string): Promise<SportsDashboardPayload> {
  const liveCached = await fetchSportsFromLiveStats(leagueLabel);
  if (liveCached) return liveCached;
  const meta = LEAGUE_NAME_TO_ID[leagueLabel] ?? LEAGUE_NAME_TO_ID['Süper Lig'];
  const dayKey = new Date().toISOString().slice(0, 10);
  const cacheKey = `fb:dash:v4:${meta.id}:${dayKey}`;
  return withCache(cacheKey, () => loadFootballDashboard(meta.id, meta.name), FOOTBALL_CACHE_MS);
}

export async function fetchWeeklyFixture(leagueLabel = 'Süper Lig'): Promise<WeeklyFixtureParams> {
  const d = await fetchSportsDashboard(leagueLabel);
  const meta = LEAGUE_NAME_TO_ID[leagueLabel] ?? LEAGUE_NAME_TO_ID['Süper Lig'];
  return {
    leagueId: meta.id,
    leagueName: d.league,
    season: FOOTBALL_SEASONS[0],
    round: d.round ?? '',
    matches: d.fixtures,
  };
}

export async function fetchMarketSnapshot(): Promise<FinancePayload> {
  const emptyPayload = (): FinancePayload => ({
    title: 'Finansal Terminal',
    stale: true,
    assets: [] as MarketAsset[],
    ticker: [],
    chartBars: [],
  });

  const fromCache = async (): Promise<FinancePayload | null> => {
    try {
      const { data } = await q
        .from('live_stats')
        .select('payload')
        .eq('stat_key', 'finance_realtime')
        .maybeSingle();
      let payload = data?.payload as { symbols?: Record<string, { price?: number; change_pct?: number }> } | undefined;
      if (!payload?.symbols) {
        const { data: appData } = await q.from('app_stats').select('payload').eq('stat_key', 'finance_overview').maybeSingle();
        payload = appData?.payload as { symbols?: Record<string, { price?: number; change_pct?: number }> } | undefined;
      }
      const symbols = payload?.symbols ?? {};
      const map = [
        ['USD/TRY', 'USDTRY'],
        ['EUR/TRY', 'EURTRY'],
        ['XAU/TRY', 'GOLD_TRY_GRAM'],
      ] as const;
      const ticker: TickerItem[] = map.map(([label, key]) => {
        const row = symbols[key];
        const p = typeof row?.price === 'number' ? row.price : null;
        const ch = typeof row?.change_pct === 'number' ? row.change_pct : null;
        return {
          id: label,
          label,
          price: p == null ? '—' : new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(p),
          change: ch == null ? '—' : `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`,
          positive: (ch ?? 0) >= 0,
        };
      });
      return { title: 'Finansal Terminal', stale: true, assets: [] as MarketAsset[], ticker, chartBars: [] };
    } catch {
      return null;
    }
  };

  try {
    const live = await fetchMarketSnapshotEngine();
    if (live?.ticker?.length) return live;
    const fb = await fromCache();
    return fb ?? live ?? emptyPayload();
  } catch {
    const fb = await fromCache();
    return fb ?? emptyPayload();
  }
}

export async function fetchSportsData(league = 'Süper Lig'): Promise<SportsDashboardPayload> {
  try {
    return await fetchSportsDashboard(league);
  } catch {
    return fallbackFixtures(league);
  }
}

export async function fetchFinanceData(): Promise<FinancePayload> {
  try {
    return await fetchMarketSnapshot();
  } catch {
    return {
      title: 'Finansal Terminal',
      stale: true,
      assets: [] as MarketAsset[],
      ticker: [],
      chartBars: [],
    };
  }
}
