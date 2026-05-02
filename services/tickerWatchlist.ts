import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMarketInstrumentCatalog, type TickerItem } from './marketApi';

export const TICKER_WATCHLIST_KEY = '@svc:nbz:ticker_watch_ids_v1';

/** Varsayılan bant sırası (Twelve `id` alanları). */
export const DEFAULT_TICKER_WATCH_IDS: readonly string[] = [
  'XU100',
  'USD/TRY',
  'EUR/TRY',
  'XAU/TRY',
  'XAG/USD',
  'BTC/USD',
  'ETH/USD',
  'SPY',
  'QQQ',
  'THYAO',
  'EREGL',
  'UKOIL',
  'XAU/USD',
];

export type TickerCatalogRow = { id: string; label: string };
export type TickerCatalogSection = { title: string; data: TickerCatalogRow[] };

/** Katalog sırası: döviz → BIST → emtia → küresel hisse → kripto (MARKET_DEFS ile uyumlu id’ler). */
const TICKER_CATALOG_SECTIONS: readonly { title: string; ids: readonly string[] }[] = [
  { title: 'Döviz (TRY)', ids: ['USD/TRY', 'EUR/TRY', 'GBP/TRY', 'CHF/TRY', 'JPY/TRY'] },
  {
    title: 'BIST & endeks',
    ids: [
      'XU100',
      'THYAO',
      'EREGL',
      'GARAN',
      'ASELS',
      'AKBNK',
      'SISE',
      'KCHOL',
      'SAHOL',
      'BIMAS',
      'TCELL',
      'TUPRS',
      'PETKM',
      'ISCTR',
    ],
  },
  { title: 'Altın, gümüş, enerji', ids: ['XAU/TRY', 'XAU/USD', 'XAG/USD', 'UKOIL'] },
  { title: 'ABD & küresel', ids: ['SPY', 'QQQ', 'AAPL', 'NVDA', 'MSFT', 'GOOGL'] },
  { title: 'Kripto', ids: ['BTC/USD', 'ETH/USD', 'SOL/USD'] },
];

export function getTickerCatalogSections(): TickerCatalogSection[] {
  const catalog = getMarketInstrumentCatalog();
  const byId = new Map(catalog.map((r) => [r.id, r]));
  const out: TickerCatalogSection[] = [];
  for (const { title, ids } of TICKER_CATALOG_SECTIONS) {
    const data: TickerCatalogRow[] = [];
    for (const id of ids) {
      const row = byId.get(id);
      if (row) data.push({ id: row.id, label: row.label });
    }
    if (data.length) out.push({ title, data });
  }
  return out;
}

export async function loadTickerWatchlist(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(TICKER_WATCHLIST_KEY);
    if (!raw) return [...DEFAULT_TICKER_WATCH_IDS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || !parsed.length) return [...DEFAULT_TICKER_WATCH_IDS];
    const allowed = new Set(getMarketInstrumentCatalog().map((x) => x.id));
    const cleaned = parsed.filter((x): x is string => typeof x === 'string' && allowed.has(x));
    return cleaned.length ? cleaned : [...DEFAULT_TICKER_WATCH_IDS];
  } catch {
    return [...DEFAULT_TICKER_WATCH_IDS];
  }
}

export async function saveTickerWatchlist(ids: string[]): Promise<void> {
  const allowed = new Set(getMarketInstrumentCatalog().map((x) => x.id));
  const next = ids.filter((id) => allowed.has(id));
  const ensured = next.length ? next : [...DEFAULT_TICKER_WATCH_IDS];
  await AsyncStorage.setItem(TICKER_WATCHLIST_KEY, JSON.stringify(ensured));
}

export function orderTickerItems(items: TickerItem[], watchIds: string[]): TickerItem[] {
  const map = new Map(items.map((t) => [t.id, t]));
  const out: TickerItem[] = [];
  for (const id of watchIds) {
    const row = map.get(id);
    if (row) out.push(row);
  }
  return out.length ? out : [...items];
}
