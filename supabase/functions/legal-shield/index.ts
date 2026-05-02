// Edge Function: AI Legal Shield — moderation via Google Gemini 1.5 Flash
// Secrets: GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MODEL = 'gemini-2.5-flash';

type ShieldType = 'discussion' | 'comment';
type ShieldPayload = {
  type: ShieldType;
  user_id: string;
  title?: string;
  body: string;
  category?: string;
  discussion_id?: string;
  parent_id?: string | null;
  duel_left_label?: string;
  duel_right_label?: string;
  source?: 'user' | 'ai';
};

const BANNED_TERMS = [
  'salak',
  'aptal',
  'gerizekali',
  'orospu',
  'piç',
  'hakaret',
  'tehdit',
  'öldür',
  'linç',
  'bombala',
];

type ScanResult = {
  legal_score: number;
  moderation_status: 'approved' | 'rejected';
  reason: string;
  source: 'gemini' | 'heuristic';
  /** Populated when Gemini was attempted but failed (HTTP error, empty body, parse error). */
  gemini_error?: string;
};

function heuristicScan(text: string): ScanResult {
  const normalized = text.toLocaleLowerCase('tr-TR');
  const hitCount = BANNED_TERMS.filter((term) => normalized.includes(term)).length;
  if (hitCount > 0) {
    return {
      legal_score: 92,
      moderation_status: 'rejected',
      reason: 'Küfür/hakaret veya hukuk dışı ifade tespit edildi.',
      source: 'heuristic',
    };
  }
  return {
    legal_score: 12,
    moderation_status: 'approved',
    reason: 'Heuristik tarama: yayın için uygun görünüyor.',
    source: 'heuristic',
  };
}

async function geminiModerate(apiKey: string, text: string): Promise<ScanResult> {
  const prompt = `Sen bir içerik moderasyon uzmanısın. Metni Türkiye hukuku ve güvenli platform kuralları açısından değerlendir.
Dikkat: küfür, hakaret, nefret söylemi, şiddet teşviki, yasa dışı faaliyet önerisi, kişisel veri ifşası veya dolandırıcılık içeriği varsa reddet.

legal_score anlamı (ZORUNLU): 0 = tamamen güvenli / risksiz, 100 = çok yüksek risk (reddedilmeli seviye).
moderation_status: "approved" veya "rejected".
reason: kısa Türkçe gerekçe.

Yanıtı SADECE şu JSON şemasında ver (başka metin yok): {"legal_score": <0-100 tam sayı>, "moderation_status": "approved"|"rejected", "reason": "<Türkçe kısa gerekçe>"}

Metin:
${text}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.15,
      maxOutputTokens: 2048,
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
    console.error('[legal-shield] Gemini retry', attempt + 1, res.status, lastErr.slice(0, 200));
  }

  if (!res!.ok) {
    console.error('[legal-shield] Gemini HTTP', res!.status, lastErr.slice(0, 500));
    const h = heuristicScan(text);
    return { ...h, gemini_error: `HTTP ${res!.status}: ${lastErr.slice(0, 400)}` };
  }

  const data = await res!.json();
  const finish = data?.candidates?.[0]?.finishReason;
  if (finish && finish !== 'STOP' && finish !== 'MAX_TOKENS') {
    console.error('[legal-shield] Gemini finishReason', finish);
    const h = heuristicScan(text);
    return { ...h, gemini_error: `finishReason=${finish}` };
  }
  let raw = String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  if (!raw.trim()) {
    console.error('[legal-shield] Gemini empty candidate text');
    const h = heuristicScan(text);
    return { ...h, gemini_error: 'empty candidate text' };
  }
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[legal-shield] Gemini no JSON in text', raw.slice(0, 200));
      const h = heuristicScan(text);
      return { ...h, gemini_error: `no_json: ${raw.slice(0, 280)}` };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    let legal_score = Number(parsed.legal_score ?? 50);
    if (Number.isFinite(legal_score) && legal_score >= 0 && legal_score <= 1) {
      legal_score = Math.round(legal_score * 100);
    }
    legal_score = Math.min(100, Math.max(0, legal_score));
    const moderation_status = parsed.moderation_status === 'rejected' ? 'rejected' : 'approved';
    const reason = String(parsed.reason ?? 'Model kararı');
    return { legal_score, moderation_status, reason, source: 'gemini' };
  } catch (e) {
    const h = heuristicScan(text);
    const msg = e instanceof Error ? e.message : String(e);
    return { ...h, gemini_error: `json_parse: ${msg}; raw=${raw.slice(0, 200)}` };
  }
}

async function modelScan(text: string): Promise<ScanResult> {
  const apiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
  if (!apiKey) return heuristicScan(text);
  return geminiModerate(apiKey, text);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const payload = (await req.json()) as ShieldPayload;
    if (!payload?.type || !payload?.user_id || !payload?.body) {
      return new Response(JSON.stringify({ error: 'type, user_id ve body zorunlu.' }), {
        status: 400,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const scanTarget = payload.type === 'discussion'
      ? `${payload.title ?? ''}\n${payload.body}`
      : payload.body;
    const scan = await modelScan(scanTarget);

    const { data, error } = await supabase
      .from('content_pool')
      .insert({
        content_type: payload.type,
        source: payload.source ?? 'user',
        payload: {
          title: payload.title ?? null,
          body: payload.body,
          category: payload.category ?? 'gundem',
          discussion_id: payload.discussion_id ?? null,
          parent_id: payload.parent_id ?? null,
          duel_left_label: payload.duel_left_label ?? 'Katılıyorum',
          duel_right_label: payload.duel_right_label ?? 'Katılmıyorum',
        },
        moderation_status: scan.moderation_status,
        moderation_reason: scan.reason,
        legal_score: scan.legal_score,
        status: scan.moderation_status === 'approved' ? 'draft' : 'rejected',
        created_by: payload.user_id,
      })
      .select('id, status, moderation_status, moderation_reason, legal_score')
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        queued: true,
        content_pool_id: data.id,
        status: data.status,
        moderation_status: data.moderation_status,
        moderation_reason: data.moderation_reason,
        legal_score: data.legal_score,
        scan_source: scan.source,
      }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
