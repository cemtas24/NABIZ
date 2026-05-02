// Edge Function: daily AI question generation
// Deploy: supabase functions deploy generate-questions
// Env vars: ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Cron: call from pg_cron or Supabase scheduled edge functions every day at 02:00
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  // Fetch top 5 most-read news articles
  const { data: articles, error: newsErr } = await supabase
    .from('news')
    .select('title, summary, content')
    .order('reader_count', { ascending: false })
    .limit(5);

  if (newsErr || !articles?.length) {
    return new Response(JSON.stringify({ error: 'No news available', detail: newsErr?.message }), {
      status: 404, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const newsBlock = articles
    .map((n, i) => `${i + 1}. ${n.title}\n${(n.summary ?? n.content ?? '').slice(0, 250)}`)
    .join('\n\n');

  const prompt = `Aşağıdaki Türkiye gündem haberlerine dayanarak 20 adet çoktan seçmeli quiz sorusu hazırla.
Kurallar:
- Her soru 4 şıklı (a, b, c, d) ve sadece 1 doğru cevap
- Türkçe, anlaşılır, güncel
- Zorluk: orta seviye
- Cevaplar kısa (maksimum 8 kelime)

Haberler:
${newsBlock}

Yanıtı SADECE JSON olarak ver, başka metin ekleme:
{"questions":[{"question":"...","option_a":"...","option_b":"...","option_c":"...","option_d":"...","correct":"a","category":"gundem"}]}`;

  const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') ?? '',
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  const claudeData = await claudeRes.json();
  const rawText: string = claudeData.content?.[0]?.text ?? '';

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return new Response(JSON.stringify({ error: 'Claude returned unparseable response' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  const { questions } = JSON.parse(jsonMatch[0]);

  const { data: inserted, error: insertErr } = await supabase
    .from('draft_questions')
    .insert(
      (questions as any[]).map((q: any) => ({
        question: q.question,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct: q.correct,
        category: q.category ?? 'gundem',
        ai_model: 'claude-haiku-4-5',
      })),
    )
    .select('id');

  if (insertErr) {
    return new Response(JSON.stringify({ error: insertErr.message }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ inserted: inserted?.length ?? 0 }), {
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
