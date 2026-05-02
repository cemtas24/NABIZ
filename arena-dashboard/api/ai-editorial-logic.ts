import { createClient } from '@supabase/supabase-js';

export type AiEditorialSuccess = {
  ok: true;
  title: string;
  summary: string;
  body: string;
  /** App: başlık altı pırlanta özet (1-2 cümle); boşsa summary kullanılır */
  appSummary: string;
  /** Sosyal elite şablon manşeti (vurucu, kısa) */
  socialHeadline: string;
  /** Doluysa istemci Görsel URL alanını doldurur */
  imageUrl?: string | null;
  /** Editor paneli için 3 alternatif elite görsel URL'i */
  imageAlternatives?: string[];
  autoPublish?: boolean;
};
export type AiEditorialFailure = { ok: false; status: number; error: string };
export type AiEditorialResult = AiEditorialSuccess | AiEditorialFailure;

export type AiEditorialEnv = {
  supabaseUrl: string;
  serviceKey: string;
  anonKey?: string;
  openaiKey?: string;
  anthropicKey?: string;
  /** https://unsplash.com/oauth/applications — Access Key (Client-ID) */
  unsplashAccessKey?: string;
  /** https://www.pexels.com/api/ — API key */
  pexelsApiKey?: string;
};

type EditorialJson = {
  title: string;
  summary: string;
  body: string;
  /** App başlığı altı özet — 1-2 cümle; yoksa summary */
  appSummary?: string;
  /** Elite sosyal kart manşeti — max ~14 kelime vurucu */
  socialHeadline?: string;
  /** Unsplash araması için kısa İngilizce anahtar kelimeler (2–6 kelime) */
  imageSearchQuery?: string;
};

const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';

function stripNullBytes(s: string): string {
  return s.replace(/\u0000/g, '');
}

/** Ham tel / RSS’ten gelen &#220; gibi kodları gerçek Türkçe harflere çevir; model çıktısında da kullan. */
function decodeHtmlEntities(s: string): string {
  const input = stripNullBytes(String(s ?? ''));
  if (!input || !/&[#a-z]/i.test(input)) return input;
  let t = input.replace(/\r\n/g, '\n');
  t = t.replace(/&#x([0-9a-f]{1,8});/gi, (m, hex: string) => {
    const cp = parseInt(hex, 16);
    return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  });
  t = t.replace(/&#(\d{1,7});/g, (m, dec: string) => {
    const cp = parseInt(dec, 10);
    return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
  });
  const named: Record<string, string> = {
    amp: '&',
    apos: "'",
    quot: '"',
    lt: '<',
    gt: '>',
    nbsp: '\u00a0',
    hellip: '…',
    mdash: '—',
    ndash: '–',
    laquo: '«',
    raquo: '»',
    uuml: 'ü',
    Uuml: 'Ü',
    ouml: 'ö',
    Ouml: 'Ö',
    ccedil: 'ç',
    Ccedil: 'Ç',
    gbreve: 'ğ',
    Gbreve: 'Ğ',
    scedil: 'ş',
    Scedil: 'Ş',
    iuml: 'ï',
    Iuml: 'Ï',
    auml: 'ä',
    Auml: 'Ä',
    eacute: 'é',
    Eacute: 'É',
    iacute: 'í',
    Iacute: 'Í',
  };
  t = t.replace(/&([a-z][a-z0-9]*);/gi, (full, name: string) => named[name.toLowerCase()] ?? full);
  return t;
}

function stripHtmlTags(s: string): string {
  return String(s ?? '').replace(/<[^>]+>/g, ' ');
}

function clampSnippet150(s: string): string {
  const clean = polishEditorialText(s).replace(/\s+/g, ' ').trim();
  if (clean.length <= 150) return clean;
  const cut = clean.slice(0, 150);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 110 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function cleanInsightText(s: string): string {
  return polishEditorialText(s)
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b\d{1,2}[:.]\d{2}(:\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function oneOrTwoSentences(s: string): string {
  const clean = cleanInsightText(s);
  if (!clean) return '';
  const parts = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  return parts.slice(0, 2).join(' ').trim() || clean;
}

function extractDirectQuotes(text: string): string[] {
  const src = preprocessWireForModel(text);
  const re = /["'“”‘’]([^"'“”‘’]{6,280})["'“”‘’]/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const q = cleanInsightText(m[1]);
    if (q.length >= 6) out.push(q);
    if (out.length >= 16) break;
  }
  return out;
}

function pickCriticalQuotes(quotes: string[]): string[] {
  const hot = /\b(asla|hay[ıi]r|kararl[ıi]y[ıi]z|anla[sş]ma yok|kesin|vazge[çc]meyiz|geri ad[ıi]m yok|son nokta)\b/i;
  const filtered = quotes.filter((q) => hot.test(q));
  return (filtered.length ? filtered : quotes).slice(0, 6);
}

function reversePunchline(text: string): string {
  const clean = cleanInsightText(text);
  if (!clean) return '';
  const parts = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const reversed = [...parts].reverse();
  const picked = reversed
    .filter((s) => !/\b(a[çc][ıi]klama yapt[ıi]|konu[sş]tu|ifade etti|de[ğg]erlendirdi)\b/i.test(s))
    .slice(0, 2)
    .reverse();
  return picked.join(' ').trim() || parts.slice(-2).join(' ').trim();
}

function extractEntities(text: string): string[] {
  const src = preprocessWireForModel(text);
  const tokens = src.match(/\b[A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+){0,2}\b/g) ?? [];
  const banned = new Set(['Türkiye', 'Ankara', 'İstanbul', 'Kaynak', 'Haberin', 'Ham', 'Govde']);
  const uniq = [...new Set(tokens.map((x) => x.trim()))].filter((x) => !banned.has(x));
  return uniq.slice(0, 6);
}

function looksLikeGarbage(text: string): boolean {
  const t = polishEditorialText(text).toLowerCase();
  if (!t) return true;
  const hits = [
    'hava durumu',
    'video galeri',
    'podcast',
    'giriş yap',
    'üye ol',
    'çerez',
    'cookie',
    'privacy',
    'kvkk',
    'reklam',
    'sponsorlu',
    'ana sayfa',
    'menü',
  ].filter((k) => t.includes(k)).length;
  return hits >= 2;
}

function detectLikelyEnglish(text: string): boolean {
  const t = polishEditorialText(text).toLowerCase();
  if (!t) return false;
  const trHits = (t.match(/\b(ve|ile|için|bir|haber|son dakika|gündem|kaynak|olarak|ancak)\b/g) ?? []).length;
  const enHits = (t.match(/\b(the|and|for|with|from|breaking|news|source|continue|read more|market|economy)\b/g) ?? []).length;
  return enHits >= 4 && enHits > trHits;
}

function normalizeUtf8(s: string): string {
  let text = stripNullBytes(String(s ?? ''))
    .replace(/AÂŞÂ/g, 'AŞA')
    .replace(/Ä°/g, 'İ')
    .replace(/IÌ‡/g, 'İ')
    .replace(/Ã¼/g, 'ü')
    .replace(/Ã¶/g, 'ö')
    .replace(/Ã§/g, 'ç')
    .replace(/ÄŸ/g, 'ğ')
    .replace(/ÅŸ/g, 'ş')
    .replace(/Ä±/g, 'ı');
  for (let i = 0; i < 2; i += 1) {
    if (!/[ÃÅÄÂÌ]/.test(text)) break;
    try {
      text = decodeURIComponent(escape(text));
    } catch {
      break;
    }
  }
  return text.normalize('NFC');
}

/** Sol panel ham tel: entity decode + UTF-8 (etiket silme yok; URL/parantez bozulmasın). */
function preprocessWireForModel(s: string): string {
  return normalizeUtf8(decodeHtmlEntities(stripNullBytes(s.trim())));
}

/** Model çıktısı / yayın metni: entity + UTF-8 + düz metin için etiket temizliği */
function polishEditorialText(s: string): string {
  return normalizeUtf8(decodeHtmlEntities(stripHtmlTags(s))).replace(/\s+\n/g, '\n').trim();
}

function guaranteedImageUrl(query: string): string {
  const safe = encodeURIComponent((query || 'luxury news editorial').trim());
  // No-key fallback so image URL field never stays empty.
  return `https://source.unsplash.com/1600x900/?${safe}`;
}

/** OpenAI / istemci gövdelerinde geçersiz surrogate kaçır */
function safeForJsonString(s: string): string {
  return stripNullBytes(s)
    .normalize('NFC')
    .replace(/[\uD800-\uDFFF]/g, '');
}

function stripCodeFences(s: string): string {
  let t = s.trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/u, '');
  }
  return t.trim();
}

function tryParseEditorialJson(content: string): EditorialJson | null {
  const trimmed = stripCodeFences(content);
  const candidates: string[] = [trimmed];
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first !== -1 && last > first) {
    candidates.push(trimmed.slice(first, last + 1));
  }
  for (const chunk of candidates) {
    try {
      const o = JSON.parse(chunk) as Record<string, unknown>;
      const title = String(o.title ?? '').trim();
      const body = String(o.body ?? '').trim();
      const summary = String(o.summary ?? '').trim();
      const imageSearchQuery = String(
        o.imageSearchQuery ?? o.image_query ?? o.stockQuery ?? '',
      ).trim();
      if (title && body) {
        const appSummary = String(o.appSummary ?? o.app_summary ?? '').trim();
        const socialHeadline = String(o.socialHeadline ?? o.social_headline ?? '').trim();
        return {
          title,
          summary,
          body,
          appSummary: appSummary || undefined,
          socialHeadline: socialHeadline || undefined,
          imageSearchQuery: imageSearchQuery || undefined,
        };
      }
    } catch {
      /* deneme */
    }
  }
  return null;
}

async function unsplashImageUrl(query: string, accessKey: string): Promise<string | null> {
  const q = query.trim().slice(0, 120);
  if (!q || !accessKey.trim()) return null;
  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=10&orientation=landscape&order_by=relevant&content_filter=high`;
  const r = await fetch(url, {
    headers: { Authorization: `Client-ID ${accessKey.trim()}` },
  });
  if (!r.ok) return null;
  const text = await r.text();
  let data: {
    results?: Array<{ width?: number; height?: number; urls?: { raw?: string; regular?: string; full?: string } }>;
  };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return null;
  }
  const best = [...(data.results ?? [])].sort(
    (a, b) => (Number(b.width ?? 0) * Number(b.height ?? 0)) - (Number(a.width ?? 0) * Number(a.height ?? 0)),
  )[0];
  const u = best?.urls?.full ?? best?.urls?.raw ?? best?.urls?.regular;
  return typeof u === 'string' && u.startsWith('http') ? u : null;
}

async function pexelsImageUrl(query: string, apiKey: string): Promise<string | null> {
  const q = query.trim().slice(0, 120);
  if (!q || !apiKey.trim()) return null;
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=15&orientation=landscape&size=large`;
  const r = await fetch(url, {
    headers: { Authorization: apiKey.trim() },
  });
  if (!r.ok) return null;
  const text = await r.text();
  let data: {
    photos?: Array<{ width?: number; height?: number; src?: { original?: string; large2x?: string; large?: string } }>;
  };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return null;
  }
  const best = [...(data.photos ?? [])].sort(
    (a, b) => (Number(b.width ?? 0) * Number(b.height ?? 0)) - (Number(a.width ?? 0) * Number(a.height ?? 0)),
  )[0];
  const u = best?.src?.original ?? best?.src?.large2x ?? best?.src?.large;
  return typeof u === 'string' && u.startsWith('http') ? u : null;
}

async function unsplashImageUrls(query: string, accessKey: string, count = 3): Promise<string[]> {
  const q = query.trim().slice(0, 120);
  if (!q || !accessKey.trim()) return [];
  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=20&orientation=landscape&order_by=relevant&content_filter=high`;
  const r = await fetch(url, {
    headers: { Authorization: `Client-ID ${accessKey.trim()}` },
  });
  if (!r.ok) return [];
  const text = await r.text();
  let data: {
    results?: Array<{ width?: number; height?: number; urls?: { raw?: string; regular?: string; full?: string } }>;
  };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return [];
  }
  const sorted = [...(data.results ?? [])].sort(
    (a, b) => (Number(b.width ?? 0) * Number(b.height ?? 0)) - (Number(a.width ?? 0) * Number(a.height ?? 0)),
  );
  const urls = sorted
    .map((p) => p.urls?.full ?? p.urls?.raw ?? p.urls?.regular ?? '')
    .filter((u) => typeof u === 'string' && u.startsWith('http'));
  return [...new Set(urls)].slice(0, count);
}

async function pexelsImageUrls(query: string, apiKey: string, count = 3): Promise<string[]> {
  const q = query.trim().slice(0, 120);
  if (!q || !apiKey.trim()) return [];
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=30&orientation=landscape&size=large`;
  const r = await fetch(url, {
    headers: { Authorization: apiKey.trim() },
  });
  if (!r.ok) return [];
  const text = await r.text();
  let data: {
    photos?: Array<{ width?: number; height?: number; src?: { original?: string; large2x?: string; large?: string } }>;
  };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return [];
  }
  const sorted = [...(data.photos ?? [])].sort(
    (a, b) => (Number(b.width ?? 0) * Number(b.height ?? 0)) - (Number(a.width ?? 0) * Number(a.height ?? 0)),
  );
  const urls = sorted
    .map((p) => p.src?.original ?? p.src?.large2x ?? p.src?.large ?? '')
    .filter((u) => typeof u === 'string' && u.startsWith('http'));
  return [...new Set(urls)].slice(0, count);
}

/** Unsplash + Pexels üzerinden canlı API araması (alternatif görseller). */
export async function fetchStockImageAlternatives(
  query: string,
  env: Pick<AiEditorialEnv, 'unsplashAccessKey' | 'pexelsApiKey'>,
  count = 6,
): Promise<string[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  const { unsplashAccessKey, pexelsApiKey } = env;
  const acc: string[] = [];
  if (unsplashAccessKey?.trim()) {
    acc.push(...(await unsplashImageUrls(q, unsplashAccessKey, count)));
  }
  if (acc.length < count && pexelsApiKey?.trim()) {
    acc.push(...(await pexelsImageUrls(q, pexelsApiKey, count)));
  }
  return [...new Set(acc)].slice(0, count);
}

function editorialAnthropicModel(): string {
  const m = String(process.env.ANTHROPIC_EDITORIAL_MODEL ?? '').trim();
  return m || 'claude-3-5-sonnet-20241022';
}

function editorialOpenAiModel(): string {
  const m = String(process.env.OPENAI_EDITORIAL_MODEL ?? '').trim();
  return m || 'gpt-4o';
}

function truncateForClient(s: string, max = 900): string {
  const t = stripNullBytes(s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

async function anthropicEditorialJson(raw: string, englishInput: boolean, anthropicKey: string): Promise<EditorialJson | null> {
  if (!anthropicKey.trim()) return null;
  const prompt = `${englishInput ? 'Ham metin İngilizce olabilir; önce kusursuz Türkçeye çevir.' : 'Ham metin Türkçeyse akıcı ve asil hale getir.'}
Sadece JSON döndür.
Şema: {"title":"...","appSummary":"...","socialHeadline":"...","summary":"...","body":"...","imageSearchQuery":"..."}
Kurallar: title en fazla 12 kelime; appSummary/summary/body aynı 1-2 cümle pırlanta App özeti; socialHeadline en fazla 14 kelime vurucu sosyal manşet; saat/link/tarih/muhabir/teknik satır yok.
Ham metin:
${safeForJsonString(raw)}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey.trim(),
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: editorialAnthropicModel(),
      max_tokens: 1200,
      temperature: 0.5,
      system:
        'Sen Nabız Elite baş editörüsün. Çift çıktı: appSummary (App pırlanta 1-2 cümle) + socialHeadline (sosyal vurucu manşet, max 14 kelime). Cevap yalnızca JSON.',
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) return null;
  const text = await res.text();
  let parsed: { content?: Array<{ type?: string; text?: string }> };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    return null;
  }
  const content = parsed.content?.find((c) => c.type === 'text')?.text ?? '';
  return tryParseEditorialJson(content);
}

export async function runAiEditorial(rawText: string, jwt: string, env: AiEditorialEnv): Promise<AiEditorialResult> {
  const { supabaseUrl, serviceKey, anonKey, openaiKey, anthropicKey, unsplashAccessKey, pexelsApiKey } = env;
  const authKey = serviceKey || anonKey || '';
  if (!supabaseUrl || !authKey) {
    return { ok: false, status: 500, error: 'Sunucu Supabase yapılandırması eksik.' };
  }
  if (!openaiKey?.trim() && !anthropicKey?.trim()) {
    return {
      ok: false,
      status: 500,
      error:
        'OPENAI_API_KEY veya ANTHROPIC_API_KEY eksik. .env güncelleyip sunucuyu yeniden başlatın.',
    };
  }
  if (!jwt) {
    return { ok: false, status: 401, error: 'Yetkisiz' };
  }

  const admin = createClient(supabaseUrl, authKey, { auth: { persistSession: false } });
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Oturum geçersiz' };
  }

  const emailOk = userData.user.email?.trim().toLowerCase() === TRUSTED_ADMIN_EMAIL;
  if (!emailOk && serviceKey) {
    const { data: profile, error: profErr } = await admin
      .from('users')
      .select('id, is_admin')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profErr || !profile?.is_admin) {
      return { ok: false, status: 403, error: 'Yalnızca admin' };
    }
  }

  const raw = preprocessWireForModel(rawText);
  if (raw.length < 8) {
    return { ok: false, status: 400, error: 'Ham metin çok kısa.' };
  }

  const englishInput = detectLikelyEnglish(raw);
  const directQuotes = extractDirectQuotes(raw);
  const criticalQuotes = pickCriticalQuotes(directQuotes);
  const reverseFocus = reversePunchline(raw);
  const entities = extractEntities(raw);
  const system = `Sen Nabız Elite platformunun baş editörüsün. ÇİFT ÇIKTI üret:
1) appSummary: App'te haber başlığının ALTINDA görünecek 1-2 cümlelik pırlanta özet — teknik kirlilik yok, can alıcı eylem.
2) socialHeadline: Elite sosyal şablon (dikey şerit + EB Garamond alanı) için VURUCU kısa manşet — en fazla 14 kelime, telgraf üslubu.
3) title: App liste başlığı (en fazla 12 kelime).
4) summary ve body: appSummary ile aynı anlamda 1-2 cümle (summary ile body aynı metin).

Zorunlu teknik format:
- Yanıtı sadece JSON ver.
- Şema: {"title":"...","appSummary":"...","socialHeadline":"...","summary":"...","body":"...","imageSearchQuery":"..."}
- "appSummary", "summary" ve "body" aynı metin olmalı (1 veya 2 cümle).
- HTML/markdown/entity kullanma.`;

  let parsed: EditorialJson | null = null;
  let openaiHttpDetail: string | null = null;
  const oaKey = openaiKey?.trim() ?? '';
  if (oaKey) {
    const userPayload = {
      model: editorialOpenAiModel(),
      temperature: 0.62,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content:
            `${englishInput ? 'ÖN KOŞUL: Ham metin İngilizce olabilir; önce profesyonel Türkçeye tam çevir.' : 'Ham metin Türkçe olabilir; yine de dili pürüzsüzleştir.'}\n` +
            `Chain-of-thought analizi (iç muhakeme):\n` +
            `1) Direct Quotes: ${criticalQuotes.join(' | ') || directQuotes.join(' | ') || 'yok'}\n` +
            `2) Criticality: kesinlik içeren beyanı önceliklendir.\n` +
            `3) Reverse Analysis odak cümlesi: ${reverseFocus || 'yok'}\n` +
            `4) Entity odak: ${entities.join(', ') || 'yok'}\n` +
            `Aşağıdaki ham metnin TÜM paragraflarını ve olgularını kullanarak yukarıdaki kurallara uygun JSON üret.\n\nHam metin:\n\n${safeForJsonString(raw)}`,
        },
      ],
    };
    let bodyStr: string;
    try {
      bodyStr = JSON.stringify(userPayload);
    } catch {
      return { ok: false, status: 400, error: 'Metin JSON’a güvenli biçimde dönüştürülemedi (geçersiz karakter).' };
    }
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${oaKey}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: bodyStr,
    });
    if (openaiRes.ok) {
      const completionText = await openaiRes.text();
      let completion: { choices?: Array<{ message?: { content?: string } }> };
      try {
        completion = JSON.parse(completionText) as typeof completion;
        parsed = tryParseEditorialJson(completion.choices?.[0]?.message?.content ?? '');
      } catch {
        parsed = null;
      }
    } else {
      const errBody = await openaiRes.text().catch(() => '');
      openaiHttpDetail = `OpenAI ${openaiRes.status}: ${truncateForClient(errBody, 500)}`;
    }
  }
  if (!parsed && anthropicKey?.trim()) {
    try {
      parsed = await anthropicEditorialJson(raw, englishInput, anthropicKey.trim());
    } catch (e) {
      const anthMsg = e instanceof Error ? e.message : String(e);
      if (!parsed) {
        return {
          ok: false,
          status: 502,
          error: openaiHttpDetail
            ? `${openaiHttpDetail} | Anthropic: ${truncateForClient(anthMsg, 400)}`
            : truncateForClient(anthMsg, 800),
        };
      }
    }
  }
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      error: openaiHttpDetail
        ? `${openaiHttpDetail} | Geçerli JSON yok; ANTHROPIC_API_KEY ile yedek denendi.`
        : 'Model çıktısı çözülemedi; geçerli JSON bulunamadı.',
    };
  }

  let imageUrl: string | null = null;
  const stockQuery =
    parsed.imageSearchQuery?.trim() ||
    (entities.length >= 2 ? `${entities[0]} ${entities[1]} together` : entities[0] ?? '') ||
    parsed.title
      .split(/\s+/)
      .slice(0, 4)
      .join(' ')
      .replace(/[^\w\s-]/g, '')
      .trim();
  const queryPool = [
    stockQuery,
    entities.length >= 2 ? `${entities[0]} ${entities[1]}` : '',
    entities[0] ?? '',
    parsed.title.split(/\s+/).slice(0, 4).join(' '),
  ]
    .map((q) => q.trim())
    .filter(Boolean);

  let imageAlternatives: string[] = [];
  for (const q of queryPool) {
    if (imageAlternatives.length >= 3) break;
    if (unsplashAccessKey?.trim()) {
      imageAlternatives = [...imageAlternatives, ...(await unsplashImageUrls(q, unsplashAccessKey, 3))];
    }
    if (imageAlternatives.length < 3 && pexelsApiKey?.trim()) {
      imageAlternatives = [...imageAlternatives, ...(await pexelsImageUrls(q, pexelsApiKey, 3))];
    }
    imageAlternatives = [...new Set(imageAlternatives)].slice(0, 3);
  }

  if (unsplashAccessKey?.trim() && stockQuery.length >= 2) {
    imageUrl = await unsplashImageUrl(stockQuery, unsplashAccessKey);
  }
  if (!imageUrl && pexelsApiKey?.trim() && stockQuery.length >= 2) {
    imageUrl = await pexelsImageUrl(stockQuery, pexelsApiKey);
  }
  if (!imageUrl) {
    imageUrl = guaranteedImageUrl(stockQuery || 'news editorial');
  }
  if (!imageAlternatives.length && imageUrl) imageAlternatives = [imageUrl];
  if (imageAlternatives[0] !== imageUrl) imageAlternatives = [imageUrl, ...imageAlternatives].slice(0, 3);

  const finalTitle = polishEditorialText(parsed.title);
  const appFromModel = oneOrTwoSentences(
    polishEditorialText(String(parsed.appSummary ?? '').trim() || (parsed.summary ?? parsed.body ?? '')),
  );
  const finalSummary = clampSnippet150(appFromModel || oneOrTwoSentences(parsed.summary ?? parsed.body ?? ''));
  const appSummaryFull =
    appFromModel ||
    oneOrTwoSentences(
      polishEditorialText(String(parsed.summary ?? '').trim() || (parsed.body ?? '')),
    ) ||
    finalSummary;
  const cleanedBody = polishEditorialText(parsed.body);
  const twoSentenceBody = oneOrTwoSentences(cleanedBody) || finalSummary;
  const finalBody = twoSentenceBody;
  const finalImage = normalizeUtf8(imageUrl ?? '');
  let socialHl = polishEditorialText(String(parsed.socialHeadline ?? '').trim() || finalTitle);
  const sw = socialHl.split(/\s+/).filter(Boolean);
  if (sw.length > 14) socialHl = sw.slice(0, 14).join(' ');

  return {
    ok: true,
    title: finalTitle,
    summary: finalSummary,
    body: finalBody,
    appSummary: (appSummaryFull.trim() || finalSummary).slice(0, 400),
    socialHeadline: socialHl || finalTitle,
    imageUrl: finalImage,
    imageAlternatives,
    /** Otonom yayın kapatıldı; yalnızca panel YAYINLA ile `news` tablosuna düşer. */
    autoPublish: false,
  };
}
