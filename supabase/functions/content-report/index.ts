// Edge Function: content ihbar — Gemini ile "bu içerik neden raporlanıyor?" triage, `reports` tablosuna yazar.
// Secrets: GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-apikey, x-client-info, content-type',
};

const MODEL = 'gemini-2.5-flash';

type Body = {
  reporter_id: string;
  target_type: 'discussion' | 'comment' | 'question_comment';
  target_id: string;
  discussion_id: string | null;
  content_snapshot: string;
  user_note?: string | null;
};

async function geminiReportWhy(apiKey: string, snapshot: string, userNote: string): Promise<{
  analysis: string;
  suggested_category: string;
}> {
  const prompt = `Bir haber / tartışma platformunda kullanıcı aşağıdaki içeriği İHBAR etti.

İçerik özeti / metin:
${snapshot.slice(0, 6000)}

Kullanıcının kısa notu (boş olabilir): ${userNote || '(yok)'}

Soru: Bu içerik tipik olarak NEDEN raporlanmış olabilir? Tarafsız, kısa bir triage özeti yaz (Türkçe, en fazla 3 kısa cümle). Ayrıca önerilen kategori seç.

Yanıtı SADECE şu JSON şemasında ver (başka metin yok):
{"analysis":"<Türkçe özet>","suggested_category":"spam"|"hate"|"harassment"|"illegal"|"misinformation"|"copyright"|"other"}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
    }),
  });

  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${t.slice(0, 400)}`);
  }

  const data = await res.json();
  let raw = String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) {
    return {
      analysis: 'Model yanıtı ayrıştırılamadı; kayıt yine de oluşturuldu.',
      suggested_category: 'other',
    };
  }
  try {
    const parsed = JSON.parse(m[0]);
    return {
      analysis: String(parsed.analysis ?? 'Özet üretilemedi.').slice(0, 2000),
      suggested_category: String(parsed.suggested_category ?? 'other').slice(0, 64),
    };
  } catch {
    return { analysis: 'JSON ayrıştırma hatası.', suggested_category: 'other' };
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const body = (await req.json()) as Body;
    if (!body?.reporter_id || !body?.target_type || !body?.target_id || !body?.content_snapshot) {
      return new Response(JSON.stringify({ error: 'reporter_id, target_type, target_id, content_snapshot zorunlu.' }), {
        status: 400,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const apiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    const userNote = (body.user_note ?? '').trim();

    let analysis = 'Gemini anahtarı tanımlı değil; manuel inceleme için kayıt oluşturuldu.';
    let category = 'other';
    if (apiKey) {
      try {
        const g = await geminiReportWhy(apiKey, body.content_snapshot, userNote);
        analysis = g.analysis;
        category = g.suggested_category;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        analysis = `Gemini hatası: ${msg.slice(0, 500)}`;
      }
    }

    const { data, error } = await supabase
      .from('reports')
      .insert({
        reporter_id: body.reporter_id,
        target_type: body.target_type,
        target_id: body.target_id,
        discussion_id: body.discussion_id || null,
        content_snapshot: body.content_snapshot.slice(0, 8000),
        user_note: userNote || null,
        gemini_analysis: analysis,
        suggested_category: category,
      })
      .select('id')
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({ ok: true, report_id: data.id, gemini_analysis: analysis, suggested_category: category }),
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
