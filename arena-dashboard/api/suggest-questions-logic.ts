import { createClient } from '@supabase/supabase-js';

export type SuggestedQuestion = {
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  category: string;
};

export type QuestionTarget = 'nabiz' | 'arena';

export type SuggestQuestionsOpts = {
  supabaseUrl?: string;
  serviceKey?: string;
};

const FALLBACK_NABIZ: SuggestedQuestion[] = [
  {
    question: 'Para politikasında “istikrar” sizin için öncelikle neyi temsil ediyor?',
    option_a: 'Fiyat istikrarı ve öngörülebilirlik',
    option_b: 'Büyüme ve istihdam önceliği',
    option_c: 'Kurumsal güven ve şeffaflık',
    category: 'ekonomi',
  },
  {
    question: 'Bu çeyrekte “lüks tüketim” dediğiniz harcama dilimini en çok nerede hissediyorsunuz?',
    option_a: 'Konut ve yaşam alanı',
    option_b: 'Deneyim ve seyahat',
    option_c: 'Koleksiyon / kültür ve sanat',
    category: 'gundem',
  },
  {
    question: 'Yapay zekâ düzenlemesinde hangi denge size daha mantıklı geliyor?',
    option_a: 'İnovasyonu hızlandıran hafif çerçeve',
    option_b: 'Riskleri sınırlayan sıkı denetim',
    option_c: 'Sektörel test alanları + kademeli kural',
    category: 'teknoloji',
  },
];

const FALLBACK_ARENA: SuggestedQuestion[] = [
  {
    question: 'Bu hafta gündemde “ya o ya bu” derseniz hangi kutuplaşma daha baskın?',
    option_a: 'Adalet / kurumlar hattı',
    option_b: 'Geçim / ekonomi hattı',
    option_c: '',
    category: 'gundem',
  },
  {
    question: 'Mahallede güvenlik mi, özgürlük mü önce gelir?',
    option_a: 'Önce güvenlik',
    option_b: 'Önce özgürlük',
    option_c: '',
    category: 'gundem',
  },
  {
    question: 'Dijitalde kimlik: anonimlik korunmalı mı, tam şeffaflık mı?',
    option_a: 'Anonimlik korunmalı',
    option_b: 'Tam şeffaflık şart',
    option_c: '',
    category: 'teknoloji',
  },
];

function sanitize(s: unknown): string {
  return String(s ?? '').replace(/\u0000/g, '').trim().normalize('NFC');
}

function normalizeCategory(raw: string): string {
  const v = sanitize(raw).toLowerCase();
  const allowed = new Set(['gundem', 'ekonomi', 'spor', 'dunya', 'teknoloji', 'siyaset']);
  return allowed.has(v) ? v : 'gundem';
}

function parseSuggestionsNabiz(content: string): SuggestedQuestion[] {
  const trimmed = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = trimmed.indexOf('[');
  const end = trimmed.lastIndexOf(']');
  const arrText = start !== -1 && end > start ? trimmed.slice(start, end + 1) : trimmed;
  const data = JSON.parse(arrText) as Array<Record<string, unknown>>;
  const out: SuggestedQuestion[] = [];
  for (const it of data) {
    const question = sanitize(it.question);
    const option_a = sanitize(it.option_a);
    const option_b = sanitize(it.option_b);
    const option_c = sanitize(it.option_c);
    if (!question || !option_a || !option_b) continue;
    out.push({
      question,
      option_a,
      option_b,
      option_c: option_c || 'Üçüncü şık (nötr / kararsız)',
      category: normalizeCategory(String(it.category ?? 'gundem')),
    });
  }
  return out.slice(0, 6);
}

function parseSuggestionsArena(content: string): SuggestedQuestion[] {
  const trimmed = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = trimmed.indexOf('[');
  const end = trimmed.lastIndexOf(']');
  const arrText = start !== -1 && end > start ? trimmed.slice(start, end + 1) : trimmed;
  const data = JSON.parse(arrText) as Array<Record<string, unknown>>;
  const out: SuggestedQuestion[] = [];
  for (const it of data) {
    const question = sanitize(it.question);
    const option_a = sanitize(it.option_a);
    const option_b = sanitize(it.option_b);
    if (!question || !option_a || !option_b) continue;
    out.push({
      question,
      option_a,
      option_b,
      option_c: '',
      category: normalizeCategory(String(it.category ?? 'gundem')),
    });
  }
  return out.slice(0, 6);
}

/** Son 24 saat `news_drafts` — AI gündem bağlamı (service role ile RLS aşımı). */
export async function fetchNewsDraftsAgendaBriefing(opts: {
  supabaseUrl: string;
  serviceKey: string;
}): Promise<string> {
  const url = opts.supabaseUrl?.trim();
  const key = opts.serviceKey?.trim();
  if (!url || !key) return '';
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from('news_drafts')
    .select('raw_input, editorial_title, category, updated_at, source_label, source_url')
    .gte('updated_at', since)
    .order('updated_at', { ascending: false })
    .limit(42);
  if (error || !data?.length) return '';
  return data
    .map((row: Record<string, unknown>, i: number) => {
      const title = String(row.editorial_title ?? '').slice(0, 220);
      const raw = String(row.raw_input ?? '').slice(0, 1800);
      const sl = row.source_label != null ? String(row.source_label).trim() : '';
      const su = row.source_url != null ? String(row.source_url).trim() : '';
      const src = [sl, su].filter(Boolean).join(' · ');
      const cat = String(row.category ?? '');
      const when = String(row.updated_at ?? '');
      return `[#${i + 1} | ${when} | ${cat}]\nBaşlık: ${title}\n${src ? `Kaynak: ${src}\n` : ''}Metin özü:\n${raw}`;
    })
    .join('\n\n———\n\n');
}

function buildPrompt(
  target: QuestionTarget,
  briefing: string,
  varietySeed: string,
): { system: string; user: string } {
  const agendaBlock =
    briefing.trim().length > 0
      ? `\n\n--- WIRE GÜNDEMİ (news_drafts, son 24 saat; Türkiye ve dünya teli) ---\n${briefing.slice(0, 14000)}\n--- SON ---\n`
      : '\n\n(Gündem teli boş: yine de Türkiye odaklı taze, çarpıcı sorular üret.)\n';

  if (target === 'nabiz') {
    return {
      system:
        'Sen Türkiye odaklı premium Nabız anket editörüsün. Dil: seçkin, ekonomi–politika ağırlıklı, ölçülü provokasyon; nefret/yasadışı yok. ' +
        'Format: tam 3 şık (A/B/C); C nötr veya “ikisi de değil / bekle-gör” tonunda olabilir. ' +
        'YASAK: jenerik şablon (“sizce hangisi”, “size göre”) tekrarı; her soru farklı çerçeve ve gerilim ekseni. ' +
        'Gündem özü verilmişse ondan somut ipuçları çıkar; yoksa yine de ezber soru üretme. ' +
        'Çıktı yalnızca geçerli JSON kök nesne.',
      user:
        '6 adet Nabız anketi. Kök: {"items":[...]}; her öğe: question, option_a, option_b, option_c, category (gundem|ekonomi|spor|dunya|teknoloji|siyaset). ' +
        'Her soru tek cümlede net tez + okuru zorlayan üçlü seçenek.' +
        agendaBlock +
        `\nÇeşitlilik tohumu (tekrar etme): ${varietySeed}`,
    };
  }
  return {
    system:
      'Sen Arena gündem editörüsün: sert, kutuplaştırıcı, yüksek gerilim; nefret söylemi ve yasadışı çağrı yok. ' +
      'Format kesinlikle İKİ KUTU (binary): yalnızca A ve B; üçüncü şık yok. ' +
      'YASAK: ezber “ya o ya bu” kalıplarını arka arkaya kopyalamak; her soru farklı eksen (kurum/ekonomi/dijital/dış politika/mahalle). ' +
      'Wire gündemi varsa ondan çatışma hatları türet. Çıktı yalnızca geçerli JSON kök nesne.',
    user:
      '6 adet Arena binary anketi. Kök: {"items":[...]}; her öğe: question, option_a, option_b, category (gundem|ekonomi|spor|dunya|teknoloji|siyaset). option_c YOK veya boş string.' +
      agendaBlock +
      `\nÇeşitlilik tohumu: ${varietySeed}`,
  };
}

export async function suggestQuestions(
  openaiKey?: string,
  target: QuestionTarget = 'nabiz',
  opts?: SuggestQuestionsOpts,
): Promise<SuggestedQuestion[]> {
  const fallback = target === 'arena' ? FALLBACK_ARENA : FALLBACK_NABIZ;
  if (!openaiKey?.trim()) return fallback;

  let briefing = '';
  if (opts?.supabaseUrl?.trim() && opts?.serviceKey?.trim()) {
    briefing = await fetchNewsDraftsAgendaBriefing({
      supabaseUrl: opts.supabaseUrl.trim(),
      serviceKey: opts.serviceKey.trim(),
    });
  }

  const varietySeed = `seed=${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const { system, user } = buildPrompt(target, briefing, varietySeed);

  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openaiKey.trim()}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify({
      model: (() => {
        const m = (process.env.OPENAI_SUGGEST_MODEL ?? process.env.OPENAI_EDITORIAL_MODEL ?? 'gpt-4o').trim();
        return m || 'gpt-4o';
      })(),
      temperature: target === 'arena' ? 0.93 : 0.79,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!r.ok) return fallback;
  const text = await r.text();
  try {
    const obj = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }> };
    const content = obj.choices?.[0]?.message?.content ?? '';
    if (!content) return fallback;
    const parsedTop = JSON.parse(content) as { items?: unknown };
    const arr = Array.isArray(parsedTop.items) ? parsedTop.items : [];
    const parsed =
      target === 'arena'
        ? parseSuggestionsArena(JSON.stringify(arr))
        : parseSuggestionsNabiz(JSON.stringify(arr));
    return parsed.length ? parsed : fallback;
  } catch {
    return fallback;
  }
}
