// Edge Function: 3-bullet Turkish news summary via Gemini 1.5 Flash
// Secret: GEMINI_API_KEY
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Google AI "Flash" tier (Generative Language API). `gemini-1.5-flash` returns 404 on v1beta for many keys; `gemini-2.5-flash` is the current stable Flash model.
const MODEL = 'gemini-2.5-flash';

async function geminiGenerate(apiKey: string, prompt: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 1024,
    },
  });

  let res: Response | null = null;
  let lastErr = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 900 * attempt));
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (res.ok) break;
    lastErr = await res.text().catch(() => '');
    if (res.status !== 429 && res.status !== 503) break;
  }

  if (!res!.ok) {
    const t = lastErr || (await res!.text().catch(() => ''));
    throw new Error(`Gemini HTTP ${res!.status}: ${t.slice(0, 400)}`);
  }
  const data = await res!.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === 'string' ? text.trim() : '';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY not configured' }), {
        status: 500,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const { content } = (await req.json()) as { content?: string };
    if (!content?.trim()) {
      return new Response(JSON.stringify({ error: 'content is required' }), {
        status: 400,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const prompt = `Sen Türkiye için çalışan bir haber editörüsün. Aşağıdaki haber metnini Türkçe olarak tam 3 madde halinde özetle.
Kurallar:
- Her madde tek satır olsun ve başında "• " (bullet) kullan.
- Toplamda sadece 3 madde; başlık, giriş veya ek açıklama yazma.
- Spekülasyon veya kaynakta olmayan iddia ekleme.

Haber metni:
${content.trim()}`;

    const summary = await geminiGenerate(apiKey, prompt);
    if (!summary) {
      return new Response(JSON.stringify({ error: 'Empty summary from model' }), {
        status: 502,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ summary }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
