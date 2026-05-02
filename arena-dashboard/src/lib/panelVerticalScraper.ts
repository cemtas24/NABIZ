import { ensureFreshPanelSession } from './panelAuthRefresh';

/** Dikey (spor / ekonomi) RSS filtreli scraper tetikler; `news.category` ile App senkronu. */
export async function triggerVerticalScraper(
  category: 'spor' | 'ekonomi',
): Promise<{ ok: boolean; message: string }> {
  const fresh = await ensureFreshPanelSession({ force: true });
  if (!fresh?.accessToken) {
    return { ok: false, message: 'Oturum yok; yeniden giriş yapın.' };
  }
  const res = await fetch('/api/trigger-scraper', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${fresh.accessToken}`,
    },
    body: JSON.stringify({ limit: 48, category }),
  });
  const text = await res.text();
  let parsed: { ok?: boolean; error?: string; output?: string } = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    return { ok: false, message: 'Sunucu yanıtı çözülemedi.' };
  }
  if (!res.ok) {
    return { ok: false, message: parsed.error ?? `HTTP ${res.status}` };
  }
  const tail = (parsed.output ?? '').trim().slice(0, 400);
  return { ok: true, message: tail || 'Scraper tamamlandı.' };
}
