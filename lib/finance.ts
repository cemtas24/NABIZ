export interface FinanceData {
  symbol: string;
  label: string;
  value: number;
  change: number;
  changePercent: number;
  currency: string;
}

let cachedData: FinanceData[] | null = null;
let lastFetch = 0;
const CACHE_DURATION = 60_000;

const TCMB_URL = 'https://www.tcmb.gov.tr/kurlar/today.xml';
const TROY_OUNCE_GRAMS = 31.1035;

const mockFinanceData: FinanceData[] = [
  { symbol: 'USD',   label: 'Dolar',    value: 38.50,    change: 0.15,   changePercent: 0.39,  currency: '₺' },
  { symbol: 'EUR',   label: 'Euro',     value: 41.20,    change: -0.08,  changePercent: -0.19, currency: '₺' },
  { symbol: 'ALTIN', label: 'Altın',    value: 3200.0,   change: 12.3,   changePercent: 0.39,  currency: '₺' },
  { symbol: 'BIST',  label: 'BIST 100', value: 9900.00,  change: -45.32, changePercent: -0.46, currency: '' },
  { symbol: 'BTC',   label: 'Bitcoin',  value: 67432.0,  change: 1204.0, changePercent: 1.82,  currency: '$' },
];

async function fetchTCMBRates(): Promise<Partial<Record<string, number>>> {
  try {
    const response = await fetch(TCMB_URL, { headers: { Accept: 'application/xml' } });
    const text = await response.text();

    const rates: Partial<Record<string, number>> = {};

    const usdMatch = text.match(/<Currency Kod="USD">[\s\S]*?<BanknoteSelling>([\d.,]+)<\/BanknoteSelling>/);
    const eurMatch = text.match(/<Currency Kod="EUR">[\s\S]*?<BanknoteSelling>([\d.,]+)<\/BanknoteSelling>/);
    const xauMatch = text.match(/<Currency Kod="XAU">[\s\S]*?<BanknoteSelling>([\d.,]+)<\/BanknoteSelling>/);

    if (usdMatch) rates['USD'] = parseFloat(usdMatch[1].replace(',', '.'));
    if (eurMatch) rates['EUR'] = parseFloat(eurMatch[1].replace(',', '.'));
    if (xauMatch) {
      const xauPerOunce = parseFloat(xauMatch[1].replace(',', '.'));
      rates['ALTIN'] = xauPerOunce / TROY_OUNCE_GRAMS;
    }

    return rates;
  } catch {
    return {};
  }
}

async function fetchBTCPrice(): Promise<number | null> {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
      { headers: { Accept: 'application/json' } },
    );
    const data = await res.json();
    return (data?.bitcoin?.usd as number) ?? null;
  } catch {
    return null;
  }
}

export async function fetchFinanceData(): Promise<FinanceData[]> {
  const now = Date.now();

  if (cachedData && now - lastFetch < CACHE_DURATION) {
    return cachedData;
  }

  try {
    const [tcmbRates, btcPrice] = await Promise.all([fetchTCMBRates(), fetchBTCPrice()]);

    const updated = mockFinanceData.map((item) => {
      const prev = cachedData?.find((d) => d.symbol === item.symbol)?.value ?? item.value;

      if (item.symbol === 'USD' && tcmbRates['USD']) {
        const newVal = tcmbRates['USD']!;
        const change = newVal - prev;
        return { ...item, value: newVal, change, changePercent: (change / prev) * 100 };
      }
      if (item.symbol === 'EUR' && tcmbRates['EUR']) {
        const newVal = tcmbRates['EUR']!;
        const change = newVal - prev;
        return { ...item, value: newVal, change, changePercent: (change / prev) * 100 };
      }
      if (item.symbol === 'ALTIN' && tcmbRates['ALTIN']) {
        const newVal = tcmbRates['ALTIN']!;
        const change = newVal - prev;
        return { ...item, value: newVal, change, changePercent: (change / prev) * 100 };
      }
      if (item.symbol === 'BTC' && btcPrice) {
        const change = btcPrice - prev;
        return { ...item, value: btcPrice, change, changePercent: (change / prev) * 100 };
      }

      // BIST: simulated
      const fluctuation = (Math.random() - 0.5) * 0.002;
      const newVal = prev * (1 + fluctuation);
      const change = newVal - prev;
      return { ...item, value: newVal, change, changePercent: (change / prev) * 100 };
    });

    cachedData = updated;
    lastFetch = now;
    return updated;
  } catch {
    if (cachedData) return cachedData;
    cachedData = mockFinanceData;
    lastFetch = now;
    return mockFinanceData;
  }
}

export function formatFinanceValue(item: FinanceData): string {
  if (item.symbol === 'BIST') {
    return `~${item.value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`;
  }
  if (item.symbol === 'BTC') {
    return `$${item.value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`;
  }
  return `${item.value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}₺`;
}

export function formatChangePercent(changePercent: number): string {
  const sign = changePercent >= 0 ? '+' : '';
  return `${sign}${changePercent.toFixed(2)}%`;
}
