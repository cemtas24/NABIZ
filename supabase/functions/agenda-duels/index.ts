// Edge: Bugünkü gündem → Gemini ile 5 Arena düello konusu
// Secret: GEMINI_API_KEY | Deploy: supabase functions deploy agenda-duels
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-apikey, x-client-info, content-type',
};

const MODEL = 'gemini-2.5-flash';

export type DuelTopic = {
  title: string;
  thesis_left: string;
  thesis_right: string;
  teaser: string;
};

async function geminiJson(apiKey: string, prompt: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.45, maxOutputTokens: 4096 },
  });
  let res: Response | null = null;
  let last = '';
  for (let i = 0; i < 4; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 800 * i));
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    if (res.ok) break;
    last = await res.text().catch(() => '');
    if (res.status !== 429 && res.status !== 503) break;
  }
  if (!res!.ok) throw new Error(`Gemini ${res!.status}: ${last.slice(0, 400)}`);
  const data = await res!.json();
  return String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const apiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY missing' }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    let body: { context?: string } = {};
    try {
      body = await req.json();
    } catch { /* noop */ }
    const extra = typeof body.context === 'string' ? body.context.trim().slice(0, 2000) : '';

    const prompt = `Sen premium bir dijital yayın editörüsün. Bugünün Türkiye ve dünya gündemini (ekonomi, siyaset, toplumsal tartışmalar) kısaca analiz et ve TAM 5 adet "Fikir Düellosu" konusu üret.

Her konu için:
- title: kısa, keskin başlık (max 12 kelime)
- thesis_left: sol kutup görüşü (tek cümle, tarafsız üslup)
- thesis_right: sağ kutup görüşü (tek cümle)
- teaser: neden şimdi tartışılıyor (tek cümle)

${extra ? `Editör notu / ek bağlam:\n${extra}\n` : ''}
Yanıtı SADECE JSON olarak ver, başka metin yok:
{"duels":[{"title":"...","thesis_left":"...","thesis_right":"...","teaser":"..."}]}`;

    let raw = await geminiJson(apiKey, prompt);
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Model JSON üretmedi');
    const parsed = JSON.parse(m[0]) as { duels?: DuelTopic[] };
    const duels = Array.isArray(parsed.duels) ? parsed.duels : [];
    const cleaned: DuelTopic[] = duels.slice(0, 5).map((d) => ({
      title: String(d.title ?? '').trim(),
      thesis_left: String(d.thesis_left ?? '').trim(),
      thesis_right: String(d.thesis_right ?? '').trim(),
      teaser: String(d.teaser ?? '').trim(),
    })).filter((d) => d.title);

    if (cleaned.length === 0) throw new Error('Boş konu listesi');

    return new Response(JSON.stringify({ ok: true, duels: cleaned }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
