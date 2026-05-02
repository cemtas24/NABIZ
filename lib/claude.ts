import { db } from '../api/client';

/**
 * 3-maddelik haber özeti — Google Gemini (Edge Function `news-summary`, GEMINI_API_KEY sunucuda).
 */
export async function generateNewsSummary(content: string): Promise<string> {
  const { data, error } = await db.functions.invoke<{ summary?: string; error?: string }>('news-summary', {
    body: { content },
  });

  if (error) {
    throw new Error(error.message ?? 'Özet servisi hatası');
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }

  const summary = data && typeof data === 'object' && 'summary' in data ? String((data as { summary?: string }).summary ?? '') : '';
  if (!summary.trim()) {
    throw new Error('Özet boş döndü');
  }

  return summary.trim();
}
