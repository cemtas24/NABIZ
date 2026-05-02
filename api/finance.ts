import {
  fetchFinanceData,
  formatChangePercent,
  formatFinanceValue,
  type FinanceData,
} from '../lib/finance';

export async function fetchFinanceDataSafe(): Promise<FinanceData[]> {
  try {
    const rows = await fetchFinanceData();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function formatFinanceValueSafe(item: FinanceData): string {
  try {
    return formatFinanceValue(item);
  } catch {
    return '--';
  }
}

export function formatChangePercentSafe(value: number): string {
  try {
    return formatChangePercent(value);
  } catch {
    return '--';
  }
}
