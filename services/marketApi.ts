import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const TWELVE_BASE = 'https://api.twelvedata.com';
const STORAGE_KEY = '@svc:market:terminal:v2';
const MARKET_CACHE_MS = 10 * 60 * 1000;

const extra = (Constants.expoConfig?.extra ??
  (Constants as unknown as { manifest2?: { extra?: { expoClient?: { extra?: { twelveDataApiKey?: string } } } } })?.manifest2?.extra?.expoClient
    ?.extra) as { twelveDataApiKey?: string } | undefined;
const TWELVE_KEY = (process.env.EXPO_PUBLIC_TWELVE_DATA_KEY ?? extra?.twelveDataApiKey ?? '').trim();

export type SparkPoint = { t: string; v: number };
export type MarketGroup = 'yerel' | 'global' | 'dijital';

export type MarketAsset = {
  id: string;
  symbol: string;
  label: string;
  price: string;
  change: string;
  trend: SparkPoint[];
  group: MarketGroup;
};

export type OhlcBar = { o: number; h: number; l: number; c: number };

export type TickerItem = {
  id: string;
  label: string;
  price: string;
  change: string;
  positive: boolean;
};

export type FinancePayload = {
  title: string;
  assets: MarketAsset[];
  ticker: TickerItem[];
  chartBars: OhlcBar[];
  stale: boolean;
};

type CacheEnvelope = { savedAt: number; payload: Omit<FinancePayload, 'stale'> };

type DefVariant = { sym: string; extra?: string };

type MarketDef = {
  id: string;
  label: string;
  decimals: number;
  group: MarketGroup;
  variants: DefVariant[];
};

const MARKET_DEFS: MarketDef[] = [
  { id: 'XU100', label: 'BIST 100', decimals: 0, group: 'yerel', variants: [{ sym: 'XU100', extra: '&mic_code=XIST' }, { sym: 'XU100', extra: '&exchange=IS' }, { sym: 'XU100' }] },
  { id: 'XAU/TRY', label: 'GRAM ALTIN', decimals: 2, group: 'yerel', variants: [{ sym: 'XAU/TRY' }] },
  { id: 'THYAO', label: 'THYAO', decimals: 2, group: 'yerel', variants: [{ sym: 'THYAO', extra: '&mic_code=XIST' }, { sym: 'THYAO', extra: '&exchange=IS' }] },
  { id: 'EREGL', label: 'EREGL', decimals: 2, group: 'yerel', variants: [{ sym: 'EREGL', extra: '&mic_code=XIST' }, { sym: 'EREGL', extra: '&exchange=IS' }] },
  { id: 'USD/TRY', label: 'USD/TRY', decimals: 2, group: 'yerel', variants: [{ sym: 'USD/TRY' }] },
  { id: 'EUR/TRY', label: 'EUR/TRY', decimals: 2, group: 'yerel', variants: [{ sym: 'EUR/TRY' }] },
  { id: 'SPY', label: 'S&P 500', decimals: 2, group: 'global', variants: [{ sym: 'SPY' }] },
  { id: 'QQQ', label: 'NASDAQ', decimals: 2, group: 'global', variants: [{ sym: 'QQQ' }] },
  { id: 'UKOIL', label: 'BRENT', decimals: 2, group: 'global', variants: [{ sym: 'UKOIL' }, { sym: 'BRN' }, { sym: 'BRENT' }] },
  { id: 'XAU/USD', label: 'ONS ALTIN', decimals: 2, group: 'global', variants: [{ sym: 'XAU/USD' }] },
  { id: 'XAG/USD', label: 'GÜMÜŞ', decimals: 3, group: 'global', variants: [{ sym: 'XAG/USD' }] },
  { id: 'BTC/USD', label: 'BITCOIN', decimals: 0, group: 'dijital', variants: [{ sym: 'BTC/USD' }, { sym: 'BTC/USDT' }] },
  { id: 'ETH/USD', label: 'ETHEREUM', decimals: 2, group: 'dijital', variants: [{ sym: 'ETH/USD' }, { sym: 'ETH/USDT' }] },
  { id: 'GARAN', label: 'GARAN', decimals: 2, group: 'yerel', variants: [{ sym: 'GARAN', extra: '&mic_code=XIST' }, { sym: 'GARAN', extra: '&exchange=IS' }] },
  { id: 'ASELS', label: 'ASELS', decimals: 2, group: 'yerel', variants: [{ sym: 'ASELS', extra: '&mic_code=XIST' }, { sym: 'ASELS', extra: '&exchange=IS' }] },
  { id: 'AKBNK', label: 'AKBNK', decimals: 2, group: 'yerel', variants: [{ sym: 'AKBNK', extra: '&mic_code=XIST' }, { sym: 'AKBNK', extra: '&exchange=IS' }] },
  { id: 'SISE', label: 'SISE', decimals: 2, group: 'yerel', variants: [{ sym: 'SISE', extra: '&mic_code=XIST' }, { sym: 'SISE', extra: '&exchange=IS' }] },
  { id: 'KCHOL', label: 'KCHOL', decimals: 2, group: 'yerel', variants: [{ sym: 'KCHOL', extra: '&mic_code=XIST' }, { sym: 'KCHOL', extra: '&exchange=IS' }] },
  { id: 'SAHOL', label: 'SAHOL', decimals: 2, group: 'yerel', variants: [{ sym: 'SAHOL', extra: '&mic_code=XIST' }, { sym: 'SAHOL', extra: '&exchange=IS' }] },
  { id: 'GBP/TRY', label: 'GBP/TRY', decimals: 2, group: 'yerel', variants: [{ sym: 'GBP/TRY' }] },
  { id: 'CHF/TRY', label: 'CHF/TRY', decimals: 2, group: 'yerel', variants: [{ sym: 'CHF/TRY' }] },
  { id: 'JPY/TRY', label: 'JPY/TRY', decimals: 2, group: 'yerel', variants: [{ sym: 'JPY/TRY' }] },
  { id: 'BIMAS', label: 'BIMAS', decimals: 2, group: 'yerel', variants: [{ sym: 'BIMAS', extra: '&mic_code=XIST' }, { sym: 'BIMAS', extra: '&exchange=IS' }] },
  { id: 'TCELL', label: 'TCELL', decimals: 2, group: 'yerel', variants: [{ sym: 'TCELL', extra: '&mic_code=XIST' }, { sym: 'TCELL', extra: '&exchange=IS' }] },
  { id: 'TUPRS', label: 'TUPRS', decimals: 2, group: 'yerel', variants: [{ sym: 'TUPRS', extra: '&mic_code=XIST' }, { sym: 'TUPRS', extra: '&exchange=IS' }] },
  { id: 'PETKM', label: 'PETKM', decimals: 2, group: 'yerel', variants: [{ sym: 'PETKM', extra: '&mic_code=XIST' }, { sym: 'PETKM', extra: '&exchange=IS' }] },
  { id: 'ISCTR', label: 'ISCTR', decimals: 2, group: 'yerel', variants: [{ sym: 'ISCTR', extra: '&mic_code=XIST' }, { sym: 'ISCTR', extra: '&exchange=IS' }] },
  { id: 'AAPL', label: 'Apple', decimals: 2, group: 'global', variants: [{ sym: 'AAPL' }] },
  { id: 'NVDA', label: 'NVIDIA', decimals: 2, group: 'global', variants: [{ sym: 'NVDA' }] },
  { id: 'MSFT', label: 'Microsoft', decimals: 2, group: 'global', variants: [{ sym: 'MSFT' }] },
  { id: 'GOOGL', label: 'Alphabet', decimals: 2, group: 'global', variants: [{ sym: 'GOOGL' }] },
  { id: 'SOL/USD', label: 'SOLANA', decimals: 2, group: 'dijital', variants: [{ sym: 'SOL/USD' }, { sym: 'SOL/USDT' }] },
];

/** Twelve quote için ek parametre (batch sonrası tek tek tamamlama). */
function quoteEnrichQueryForDef(def: MarketDef): string {
  const ex = def.variants[0]?.extra ?? '';
  if (ex.includes('mic_code=XIST')) return 'mic_code=XIST';
  return '';
}

function allBatchQuoteSymbols(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of MARKET_DEFS) {
    const sym = d.variants[0]?.sym;
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
  }
  return out;
}

function normSpark(series: number[]): SparkPoint[] {
  if (!series.length) return [];
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const span = hi - lo || 1;
  return series.map((value, i) => ({ t: String(i), v: ((value - lo) / span) * 100 }));
}

function fmtPrice(n: number, maxFrac: number): string {
  return new Intl.NumberFormat('tr-TR', {
    maximumFractionDigits: maxFrac,
    minimumFractionDigits: 0,
  }).format(n);
}

function pctChange(series: number[]): string {
  if (series.length < 2) return '—';
  const first = series[0];
  const last = series[series.length - 1];
  if (!Number.isFinite(first) || !Number.isFinite(last) || first === 0) return '—';
  const p = ((last - first) / first) * 100;
  const sign = p > 0 ? '+' : '';
  return `${sign}${p.toFixed(2)}%`;
}

function parsePct(change: string): boolean {
  const t = change.trim();
  if (!t || t === '—') return true;
  return !t.startsWith('-');
}

async function fetchJson<T>(url: string): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function readEnvelope(): Promise<CacheEnvelope | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope;
    if (!parsed?.savedAt || !parsed?.payload) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writePayload(payload: Omit<FinancePayload, 'stale'>): Promise<void> {
  const row: CacheEnvelope = { savedAt: Date.now(), payload };
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(row));
  } catch {}
}

type SeriesResult = { closes: number[]; ohlc: OhlcBar[] };

async function fetchSeriesAndOhlc(sym: string, extra = ''): Promise<SeriesResult> {
  if (!TWELVE_KEY) return { closes: [], ohlc: [] };
  const url = `${TWELVE_BASE}/time_series?symbol=${encodeURIComponent(sym)}&interval=1h&outputsize=32${extra}&apikey=${encodeURIComponent(TWELVE_KEY)}`;
  const json = await fetchJson<{
    values?: Array<{ open?: string; high?: string; low?: string; close?: string }>;
    status?: string;
    message?: string;
  }>(url);
  if (json.status === 'error') throw new Error(json.message ?? 'twelve_error');
  const values = Array.isArray(json.values) ? json.values : [];
  const rows = [...values].reverse();
  const closes: number[] = [];
  const ohlc: OhlcBar[] = [];
  for (const row of rows) {
    const o = Number.parseFloat(String(row.open ?? '').replace(',', '.'));
    const h = Number.parseFloat(String(row.high ?? '').replace(',', '.'));
    const l = Number.parseFloat(String(row.low ?? '').replace(',', '.'));
    const c = Number.parseFloat(String(row.close ?? '').replace(',', '.'));
    if (Number.isFinite(c)) closes.push(c);
    if (Number.isFinite(o) && Number.isFinite(h) && Number.isFinite(l) && Number.isFinite(c)) {
      ohlc.push({ o, h, l, c });
    }
  }
  return { closes, ohlc };
}

type QuoteSnap = { close: number | null; pct: string | null };

/** Twelve / mixed TR–US string → finite number (null if empty / invalid). */
function parseTwelveNumber(raw: unknown): number | null {
  const s0 = String(raw ?? '').trim();
  if (!s0) return null;
  let s = s0.replace(/\s/g, '');
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function parseQuoteBlock(block: unknown): QuoteSnap {
  if (!block || typeof block !== 'object') return { close: null, pct: null };
  const b = block as { close?: string; price?: string; percent?: string; change?: string; last?: string };
  const raw = b.close ?? b.price ?? b.last;
  const n = parseTwelveNumber(raw);
  const close = n != null && n !== 0 ? n : null;
  const pctRaw = b.percent;
  let pct: string | null = null;
  if (pctRaw != null && String(pctRaw).trim()) {
    const ps = String(pctRaw).trim();
    if (ps.includes('%')) {
      pct = ps.startsWith('-') || ps.startsWith('+') ? ps : `+${ps}`;
    } else {
      const p = Number.parseFloat(ps.replace(',', '.'));
      if (Number.isFinite(p)) {
        const sign = p > 0 ? '+' : '';
        pct = `${sign}${p.toFixed(2)}%`;
      }
    }
  }
  return { close, pct };
}

async function fetchQuoteSnap(sym: string, query = ''): Promise<QuoteSnap> {
  if (!TWELVE_KEY) return { close: null, pct: null };
  const q = query ? (query.startsWith('&') ? query : `&${query}`) : '';
  const url = `${TWELVE_BASE}/quote?symbol=${encodeURIComponent(sym)}${q}&apikey=${encodeURIComponent(TWELVE_KEY)}`;
  try {
    const json = await fetchJson<Record<string, unknown>>(url);
    if (json.status === 'error') return { close: null, pct: null };
    return parseQuoteBlock(json);
  } catch {
    return { close: null, pct: null };
  }
}

async function fetchBatchQuotes(symbols: readonly string[]): Promise<Map<string, QuoteSnap>> {
  const out = new Map<string, QuoteSnap>();
  if (!TWELVE_KEY || !symbols.length) return out;
  const joined = symbols.join(',');
  const url = `${TWELVE_BASE}/quote?symbol=${encodeURIComponent(joined)}&apikey=${encodeURIComponent(TWELVE_KEY)}`;
  try {
    const json = (await fetchJson<Record<string, unknown>>(url)) as Record<string, unknown>;
    if (json.status === 'error') return out;
    const skip = new Set(['status', 'message', 'code', 'meta']);
    for (const key of Object.keys(json)) {
      if (skip.has(key)) continue;
      const block = json[key];
      if (!block || typeof block !== 'object') continue;
      const snap = parseQuoteBlock(block);
      if (snap.close != null || snap.pct) out.set(key, snap);
    }
  } catch {}
  return out;
}

const QUOTE_CHUNK = 5;

async function fetchAllBatchQuotes(): Promise<Map<string, QuoteSnap>> {
  const merged = new Map<string, QuoteSnap>();
  const all = allBatchQuoteSymbols();
  for (let i = 0; i < all.length; i += QUOTE_CHUNK) {
    const slice = all.slice(i, i + QUOTE_CHUNK) as readonly string[];
    const part = await fetchBatchQuotes(slice);
    for (const [k, v] of part) merged.set(k, v);
  }
  return merged;
}

function quoteSnapForDef(def: MarketDef, quoteSnaps: Map<string, QuoteSnap>): QuoteSnap {
  let merged: QuoteSnap = { close: null, pct: null };
  for (const v of def.variants) {
    const s = quoteSnaps.get(v.sym);
    if (!s) continue;
    if (merged.close == null && s.close != null) merged = { ...merged, close: s.close };
    if (!merged.pct && s.pct) merged = { ...merged, pct: s.pct };
    if (merged.close != null && merged.pct) break;
  }
  return merged;
}

async function loadOneDef(def: MarketDef, cachedAsset: MarketAsset | undefined, quoteSnaps: Map<string, QuoteSnap>): Promise<{ asset: MarketAsset; ohlc: OhlcBar[] }> {
  let closes: number[] = [];
  let lastOhlc: OhlcBar[] = [];
  for (const v of def.variants) {
    try {
      const r = await fetchSeriesAndOhlc(v.sym, v.extra ?? '');
      if (r.closes.length) {
        closes = r.closes;
        lastOhlc = r.ohlc;
        break;
      }
    } catch {}
  }
  const fb = cachedAsset;
  const snap = quoteSnapForDef(def, quoteSnaps);
  const latestSeries = closes.length ? closes[closes.length - 1] : NaN;
  const qClose = snap.close != null && Number.isFinite(snap.close) && snap.close !== 0 ? snap.close : NaN;
  const latest =
    Number.isFinite(latestSeries) && latestSeries !== 0 ? latestSeries : Number.isFinite(qClose) ? qClose : NaN;

  const priceStr = Number.isFinite(latest) && latest !== 0 ? fmtPrice(latest, def.decimals) : (fb?.price ?? '—');

  let changeStr = '—';
  if (closes.length >= 2) changeStr = pctChange(closes);
  else if (snap.pct) changeStr = snap.pct;
  else if (fb?.change && fb.change !== '—') changeStr = fb.change;

  const trend =
    closes.length >= 2
      ? normSpark(closes)
      : closes.length === 1
        ? normSpark([closes[0], closes[0]])
        : fb?.trend && fb.trend.length >= 2
          ? fb.trend
          : [];

  const asset: MarketAsset = {
    id: def.id,
    symbol: def.id,
    label: def.label,
    group: def.group,
    price: priceStr,
    change: changeStr,
    trend,
  };
  return { asset, ohlc: lastOhlc };
}

/** Kısa ticker etiketleri (üst şerit). */
const TICKER_LABEL: Record<string, string> = {
  XU100: 'BIST 100',
  'XAU/TRY': 'ALTIN',
  'USD/TRY': 'USD/TRY',
  'EUR/TRY': 'EUR/TRY',
  'BTC/USD': 'BITCOIN',
  'ETH/USD': 'ETHEREUM',
  SPY: 'S&P 500',
  QQQ: 'NASDAQ',
  UKOIL: 'BRENT',
  'XAU/USD': 'ONS ALTIN',
  'XAG/USD': 'GÜMÜŞ',
  THYAO: 'THYAO',
  EREGL: 'EREGL',
  GARAN: 'GARAN',
  ASELS: 'ASELS',
  AKBNK: 'AKBNK',
  SISE: 'SISE',
  KCHOL: 'KCHOL',
  SAHOL: 'SAHOL',
  'GBP/TRY': 'GBP/TRY',
  'CHF/TRY': 'CHF/TRY',
  'JPY/TRY': 'JPY/TRY',
  BIMAS: 'BIMAS',
  TCELL: 'TCELL',
  TUPRS: 'TUPRS',
  PETKM: 'PETKM',
  ISCTR: 'ISCTR',
  AAPL: 'AAPL',
  NVDA: 'NVDA',
  MSFT: 'MSFT',
  GOOGL: 'GOOGL',
  'SOL/USD': 'SOLANA',
};

export type MarketInstrumentMeta = { id: string; label: string; group: MarketGroup };

export function getMarketInstrumentCatalog(): MarketInstrumentMeta[] {
  return MARKET_DEFS.map((d) => ({ id: d.id, label: d.label, group: d.group }));
}

function buildTicker(assets: MarketAsset[]): TickerItem[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const items: TickerItem[] = [];
  for (const def of MARKET_DEFS) {
    const a = byId.get(def.id);
    if (!a) continue;
    const pos = parsePct(a.change);
    const ch = a.change === '—' ? '—' : a.change;
    const label = TICKER_LABEL[def.id] ?? def.label;
    items.push({
      id: def.id,
      label,
      price: a.price,
      change: ch,
      positive: pos,
    });
  }
  return items;
}

async function fillMissingFromDirectQuote(def: MarketDef, asset: MarketAsset): Promise<MarketAsset> {
  if (asset.price !== '—') return asset;
  for (const v of def.variants) {
    const q = v.extra?.startsWith('&') ? v.extra.slice(1) : v.extra ?? '';
    const snap = await fetchQuoteSnap(v.sym, q);
    if (snap.close == null) continue;
    const priceStr = fmtPrice(snap.close, def.decimals);
    const changeStr = snap.pct ?? asset.change;
    const trend =
      asset.trend.length >= 2 ? asset.trend : snap.close != null ? normSpark([snap.close, snap.close]) : [];
    return { ...asset, price: priceStr, change: changeStr, trend };
  }
  return asset;
}

function emptyPayload(): Omit<FinancePayload, 'stale'> {
  const assets: MarketAsset[] = MARKET_DEFS.map((d) => ({
    id: d.id,
    symbol: d.id,
    label: d.label,
    group: d.group,
    price: '—',
    change: '—',
    trend: [],
  }));
  return {
    title: 'Finansal Terminal',
    assets,
    ticker: buildTicker(assets),
    chartBars: [] as OhlcBar[],
  };
}

export async function fetchMarketSnapshot(): Promise<FinancePayload> {
  const cached = await readEnvelope();
  const cacheFresh = Boolean(cached && Date.now() - cached.savedAt <= MARKET_CACHE_MS);
  if (cacheFresh) return { ...cached!.payload, stale: false };

  const cacheMap = new Map((cached?.payload.assets ?? []).map((a) => [a.id, a]));

  try {
    const quoteSnaps = await fetchAllBatchQuotes();

    const enrichSeen = new Set<string>();
    for (const d of MARKET_DEFS) {
      const sym = d.variants[0]?.sym;
      if (!sym || enrichSeen.has(sym)) continue;
      enrichSeen.add(sym);
      if (quoteSnaps.get(sym)?.close != null) continue;
      const q = quoteEnrichQueryForDef(d);
      const s = await fetchQuoteSnap(sym, q);
      const prev = quoteSnaps.get(sym) ?? { close: null, pct: null };
      quoteSnaps.set(sym, {
        close: s.close ?? prev.close,
        pct: s.pct ?? prev.pct,
      });
    }

    const rows = await Promise.all(MARKET_DEFS.map((def) => loadOneDef(def, cacheMap.get(def.id), quoteSnaps)));
    const filled = await Promise.all(
      rows.map(async ({ asset, ohlc }, idx) => {
        const next = await fillMissingFromDirectQuote(MARKET_DEFS[idx], asset);
        return { asset: next, ohlc };
      }),
    );
    const assets = filled.map((r) => r.asset);
    let chartBars: OhlcBar[] = cached?.payload.chartBars?.length ? [...cached.payload.chartBars] : [];
    for (const { asset, ohlc } of filled) {
      if (ohlc.length >= 8) {
        if (asset.id === 'SPY') chartBars = ohlc.slice(-40);
        else if (asset.id === 'XU100' && !chartBars.length) chartBars = ohlc.slice(-40);
      }
    }

    const payload: Omit<FinancePayload, 'stale'> = {
      title: 'Finansal Terminal',
      assets,
      ticker: buildTicker(assets),
      chartBars,
    };
    await writePayload(payload);
    return { ...payload, stale: false };
  } catch {
    if (cached?.payload) {
      return { ...cached.payload, stale: true };
    }
    const empty = emptyPayload();
    return { ...empty, stale: true };
  }
}
