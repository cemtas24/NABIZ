import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { publishNewsWithFreshSession } from '../lib/panelAuthRefresh';
import { useSession } from '../context/SessionContext';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime';
import type { NewsDraftRow } from '../lib/types';
import { paintEliteOverlay, paintEliteSocialCard } from '../lib/eliteSocialCardCanvas';
import {
  ELITE_CONTENT_X,
  ELITE_STRIP_WIDTH,
  buildInsightCaption,
  getEliteStripLayout,
  sanitizeCardHeadline,
  shortSourceForStrip,
} from '../lib/socialEliteCardText';

const categories = ['gundem', 'ekonomi', 'spor', 'dunya', 'teknoloji', 'siyaset'] as const;
const STRIP_PREVIEW_W = `${((ELITE_STRIP_WIDTH / 1080) * 100).toFixed(3)}%`;
const CONTENT_PREVIEW_INSET = `${((ELITE_CONTENT_X / 1080) * 100).toFixed(3)}%`;
const VIDEO_MIME_CANDIDATES = ['video/mp4;codecs=h264', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

function decodeHtmlEntities(value: string): string {
  if (!value || !/&[#a-z]/i.test(value)) return value;
  let t = value.replace(/\r\n/g, '\n');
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
  };
  t = t.replace(/&([a-z][a-z0-9]*);/gi, (full, name: string) => named[name.toLowerCase()] ?? full);
  return t;
}

/** Nabız ve ham tel görünümü: HTML entity decode + UTF-8 onarım */
function polishDisplayText(value?: string | null): string {
  return normalizeUtf8Text(decodeHtmlEntities(value ?? ''));
}

function normalizeUtf8Text(value?: string | null): string {
  if (!value) return '';
  let patched = value
    .replace(/AÂŞÂ/g, 'AŞA')
    .replace(/Ä°/g, 'İ')
    .replace(/IÌ‡/g, 'İ')
    .replace(/Ã¼/g, 'ü')
    .replace(/Ã¶/g, 'ö')
    .replace(/Ã§/g, 'ç')
    .replace(/ÄŸ/g, 'ğ')
    .replace(/ÅŸ/g, 'ş')
    .replace(/Ä±/g, 'ı');
  // Recover mojibake in loops: UTF-8 bytes interpreted as latin-1/cp1252.
  for (let i = 0; i < 2; i += 1) {
    if (!/[ÃÅÄÂÌ]/.test(patched)) break;
    try {
      patched = decodeURIComponent(escape(patched));
    } catch {
      break;
    }
  }
  return patched.normalize('NFC').replace(/\u0000/g, '');
}

function parseKaynakUrl(raw: string): string {
  return (raw.match(/Kaynak:\s*(https?:\/\/\S+)/i)?.[1] ?? '').trim();
}

function parseBracketSourceLabel(raw: string): string {
  return (raw.match(/^\[([^\]]+)\]\s*/)?.[1] ?? '').trim();
}

function parseRawPublishedIso(raw: string): string {
  return (raw.match(/Tarih:\s*([^\n]+)/i)?.[1] ?? '').trim();
}

function extractRawContentFromWire(raw: string): string | null {
  const m = raw.match(/Haberin Asli \(Ham Govde\):\s*([\s\S]*)$/i);
  const t = (m?.[1] ?? '').trim();
  return t || null;
}

function condenseWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Ham gövde ile editoryal metin birebir / neredeyse aynıysa true (yayına hazır sayma). */
function editorialLooksLikeVerbatim(rawPlain: string, body: string): boolean {
  const r = condenseWs(rawPlain).slice(0, 8000);
  const b = condenseWs(body);
  if (b.length < 28) return true;
  if (b.length > 100 && r.includes(b)) return true;
  const rw = new Set(r.match(/[a-zğüşıöçâîû0-9]+/gi) ?? []);
  const bw = new Set(b.match(/[a-zğüşıöçâîû0-9]+/gi) ?? []);
  if (bw.size === 0) return true;
  let inter = 0;
  for (const w of bw) if (rw.has(w.toLowerCase())) inter += 1;
  if (inter / bw.size > 0.78) return true;
  return false;
}

function firstImageUrlInText(s: string): string {
  const m = s.match(/https?:\/\/[^\s<>"')]+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s<>"')]+)?/i);
  return (m?.[0] ?? '').trim();
}

function firstVideoUrlInText(s: string): string {
  const m = s.match(/https?:\/\/[^\s<>"')]+\.(?:mp4|webm|mov|m4v)(?:\?[^\s<>"')]+)?/i);
  return (m?.[0] ?? '').trim();
}

function pickSupportedVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const mime of VIDEO_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return null;
}

function formatTrIso(iso: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'medium' });
  } catch {
    return iso;
  }
}

function formatTrTime(iso: string): string {
  if (!iso) return '--:--';
  try {
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

/** Postgres / PostgREST için güvenli metin (NULL byte vb.) */
function sanitizeDbText(value: string): string {
  return value.replace(/\u0000/g, '').normalize('NFC');
}

function parseAlternatives(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((v) => normalizeUtf8Text(String(v ?? '')).trim())
      .filter(Boolean)
      .slice(0, 3);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      return parseAlternatives(JSON.parse(value) as unknown);
    } catch {
      return [];
    }
  }
  return [];
}

function isGarbageRow(_r: NewsDraftRow): boolean {
  return false;
}

function toMillis(v?: string | null): number {
  if (!v) return 0;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : 0;
}

function resolveDraftPublishedMs(d: NewsDraftRow): number {
  const direct = toMillis(d.published_at ?? null);
  if (direct > 0) return direct;
  const parsed = parseRawPublishedIso(d.raw_input ?? '');
  return toMillis(parsed || d.created_at);
}

function sortDraftsChronological(rows: NewsDraftRow[]): NewsDraftRow[] {
  return [...rows].sort((a, b) => {
    const p = resolveDraftPublishedMs(b) - resolveDraftPublishedMs(a);
    if (p !== 0) return p;
    const c = toMillis(b.created_at) - toMillis(a.created_at);
    if (c !== 0) return c;
    return String(b.id).localeCompare(String(a.id));
  });
}

function dedupeDraftsBySource(rows: NewsDraftRow[]): NewsDraftRow[] {
  const bySource = new Map<string, NewsDraftRow>();
  const out: NewsDraftRow[] = [];
  for (const row of rows) {
    const key = String(row.source_url ?? '').trim().toLocaleLowerCase('tr-TR');
    if (!key) {
      out.push(row);
      continue;
    }
    if (!bySource.has(key)) {
      bySource.set(key, row);
    }
  }
  return [...bySource.values(), ...out];
}

function makeEmergencyDraft(reason: string): NewsDraftRow {
  const now = new Date().toISOString();
  return {
    id: `emergency-${Date.now()}`,
    raw_input:
      `[SISTEM AKISI]\nKaynak: local://fallback\nTarih: ${now}\n\nHaberin Asli (Ham Govde):\n` +
      'Scraper akışı takip ediliyor. Yeni kayıt gelir gelmez bu satır otomatik yenilenir.',
    editorial_title: 'Akış Bekleniyor',
    editorial_summary: reason,
    editorial_body: 'Scraper bağlantısı aktif. Yeni haber saniyeler içinde listeye düşecektir.',
    editorial_content: 'Scraper bağlantısı aktif. Yeni haber saniyeler içinde listeye düşecektir.',
    image_url: null,
    raw_image_url: null,
    source_url: 'local://fallback',
    source_label: 'SİSTEM',
    category: 'gundem',
    status: 'awaiting_feed',
    created_by: '',
    published_news_id: null,
    published_at: now,
    created_at: now,
    updated_at: now,
  };
}

export default function DraftsPage() {
  const navigate = useNavigate();
  const { admin, accessToken } = useSession();
  const [drafts, setDrafts] = useState<NewsDraftRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [socialHeadline, setSocialHeadline] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('gundem');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlternatives, setImageAlternatives] = useState<string[]>([]);
  const [isBreaking, setIsBreaking] = useState(false);
  const [showPolling, setShowPolling] = useState(true);
  const [busyAi, setBusyAi] = useState(false);
  const [busyPub, setBusyPub] = useState(false);
  const [busyStockImages, setBusyStockImages] = useState(false);
  const [msg, setMsg] = useState('');
  const [newsPulse, setNewsPulse] = useState(0);
  const autoAiInFlightRef = useRef<Set<string>>(new Set());
  const autoSocialBusyRef = useRef(false);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const openDraft = useCallback((d: NewsDraftRow) => {
    setSelectedId(d.id);
    const ext = d as NewsDraftRow & { editorial_content?: string | null; raw_content?: string | null };
    const wire =
      (ext.raw_input ?? '').trim() ||
      (ext.raw_content
        ? `[${ext.source_label ?? 'KAYNAK'}]\nKaynak: ${(ext.source_url ?? '').trim()}\n\nHaberin Asli (Ham Govde):\n${ext.raw_content}`
        : '');
    setRawInput(polishDisplayText(wire));
    setTitle(polishDisplayText(d.editorial_title));
    setSummary(polishDisplayText(d.editorial_summary));
    const eliteBody = (ext.editorial_content ?? d.editorial_body ?? '').trim();
    setBody(polishDisplayText(eliteBody || d.editorial_body));
    setCategory((d.category as (typeof categories)[number]) ?? 'gundem');
    setImageUrl(normalizeUtf8Text(d.image_url));
    setImageAlternatives(
      [
        ...parseAlternatives((d as NewsDraftRow & { image_alternatives_json?: unknown }).image_alternatives_json),
        normalizeUtf8Text(d.image_url ?? ''),
        normalizeUtf8Text(d.raw_image_url ?? ''),
      ]
        .map((u) => u.trim())
        .filter(Boolean)
        .slice(0, 3),
    );
    setIsBreaking(Boolean((d as NewsDraftRow & { is_breaking?: boolean }).is_breaking));
    setShowPolling((d as NewsDraftRow & { show_polling?: boolean }).show_polling ?? true);
    setMsg('');
  }, []);

  const loadDrafts = useCallback(async () => {
    let raw: NewsDraftRow[] = [];
    const rpc = await supabase.rpc('fetch_news_drafts_strict', { p_limit: 300 });
    if (!rpc.error && rpc.data) {
      raw = (rpc.data as NewsDraftRow[]) ?? [];
    } else {
      const ordered = await supabase
        .from('news_drafts')
        .select('*')
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(300);
      if (ordered.error) {
        const errText = String(ordered.error.message ?? '').toLowerCase();
        const missingPublishedAt =
          errText.includes('published_at') || errText.includes('schema cache') || errText.includes('column');
        if (!missingPublishedAt) {
          setMsg(ordered.error.message);
          return;
        }
        // Legacy schema fallback: keep timeline by created_at until migration is applied.
        const fallback = await supabase
          .from('news_drafts')
          .select('*')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(300);
        if (fallback.error) {
          setMsg(fallback.error.message);
          return;
        }
        raw = (fallback.data ?? []) as NewsDraftRow[];
      } else {
        raw = (ordered.data ?? []) as NewsDraftRow[];
      }
    }
    const rows = dedupeDraftsBySource(sortDraftsChronological(raw.filter((r) => !isGarbageRow(r))));
    if (rows.length > 0) {
      setDrafts(rows);
      const sel = selectedIdRef.current;
      if (!sel || !rows.some((r) => r.id === sel)) {
        openDraft(rows[0]);
      }
      return;
    }

    // If drafts are empty, bootstrap from latest published news
    const { data: latestNews, error: newsErr } = await supabase
      .from('news')
      .select('title, summary, content, image_url, video_url, category, published_at')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(20);
    if (newsErr) {
      setMsg(newsErr.message);
      const emergency = makeEmergencyDraft('Veritabanı gecikmesi algılandı.');
      setDrafts([emergency]);
      openDraft(emergency);
      return;
    }
    if (!latestNews?.length || !admin?.id) {
      setDrafts([]);
      setMsg('Son 5 haber zorla yükleniyor...');
      const { data: latestFive } = await supabase
        .from('news')
        .select('id, title, summary, content, image_url, video_url, category, published_at, is_breaking, show_polling')
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(5);
      const pseudo = (latestFive ?? []).map((n) => ({
        id: String(n.id),
        raw_input: normalizeUtf8Text(
          `[CANLI AKIŞ] ${n.title ?? ''}\nKaynak: local://news\nTarih: ${n.published_at ?? new Date().toISOString()}\n\nHaberin Asli (Ham Govde):\n${n.content ?? ''}`,
        ),
        editorial_title: n.title ?? null,
        editorial_summary: n.summary ?? null,
        editorial_body: n.content ?? null,
        image_url: n.image_url ?? null,
        raw_image_url: n.image_url ?? null,
        video_url: (n as { video_url?: string | null }).video_url ?? null,
        raw_video_url: (n as { video_url?: string | null }).video_url ?? null,
        source_url: null,
        source_label: 'CANLI',
        category: n.category ?? 'gundem',
        is_breaking: Boolean((n as { is_breaking?: boolean }).is_breaking),
        show_polling: (n as { show_polling?: boolean }).show_polling ?? true,
        status: 'published',
        created_by: '',
        published_news_id: String(n.id),
        created_at: n.published_at ?? new Date().toISOString(),
        updated_at: n.published_at ?? new Date().toISOString(),
      })) as NewsDraftRow[];
      const sortedPseudo = dedupeDraftsBySource(sortDraftsChronological(pseudo));
      if (sortedPseudo.length) {
        setDrafts(sortedPseudo);
        openDraft(sortedPseudo[0]);
      } else {
        const emergency = makeEmergencyDraft('Yeni haber bekleniyor.');
        setDrafts([emergency]);
        openDraft(emergency);
      }
      return;
    }

    const bootRows = latestNews.map((n) => ({
      raw_input: normalizeUtf8Text(
        `Baslik: ${n.title ?? ''}\n\nOzet: ${n.summary ?? ''}\n\nHaberin Asli (Ham Govde):\n${n.content ?? ''}`,
      ),
      published_at: n.published_at ?? new Date().toISOString(),
      editorial_title: n.title ?? null,
      editorial_summary: n.summary ?? null,
      editorial_body: n.content ?? null,
      image_url: n.image_url ?? null,
      video_url: (n as { video_url?: string | null }).video_url ?? null,
      raw_video_url: (n as { video_url?: string | null }).video_url ?? null,
      category: n.category ?? 'gundem',
      status: 'draft',
      created_by: admin.id,
    }));

    const { data: inserted, error: insErr } = await supabase
      .from('news_drafts')
      .insert(bootRows)
      .select('*');
    if (insErr) {
      setMsg(insErr.message);
      setDrafts([]);
      return;
    }
    const fresh = dedupeDraftsBySource(sortDraftsChronological((inserted ?? []) as NewsDraftRow[]));
    if (fresh.length) {
      setDrafts(fresh);
      openDraft(fresh[0]);
    } else {
      const emergency = makeEmergencyDraft('Draft tablosu henüz dolmadı.');
      setDrafts([emergency]);
      openDraft(emergency);
    }
    setMsg(`Taslak listesi haberlerden otomatik dolduruldu (${fresh.length}).`);
  }, [admin?.id, openDraft]);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  useEffect(() => {
    if (!accessToken) return;
    const hdr = {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${accessToken}`,
    } as const;
    void Promise.all([
      fetch('/api/cleanup-news-drafts', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ mode: 'hours', keepHours: 24 }),
      }),
      fetch('/api/cleanup-news-drafts', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ mode: 'sweep_1800' }),
      }),
    ]).catch(() => {
      /* sessiz */
    });
  }, [accessToken]);

  useEffect(() => {
    const id = setInterval(() => {
      void loadDrafts();
    }, 15000);
    return () => clearInterval(id);
  }, [loadDrafts]);

  useSupabaseRealtime('news_drafts', () => {
    void loadDrafts();
  });

  useSupabaseRealtime('news', () => {
    setNewsPulse((n) => n + 1);
    void loadDrafts();
    setMsg('Supabase Realtime: `news` tablosunda değişiklik algılandı (mobil dinleyiciler saniyeler içinde güncellenir).');
  });

  const wireRoom = useMemo(() => {
    const d = drafts.find((x) => x.id === selectedId);
    const url = (d?.source_url ?? '').trim() || parseKaynakUrl(rawInput);
    const label = (d?.source_label ?? '').trim() || parseBracketSourceLabel(rawInput);
    const rawImg = (d?.raw_image_url ?? '').trim() || firstImageUrlInText(rawInput);
    const rawVideo =
      ((d as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null })?.video_url ?? '').trim() ||
      ((d as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null })?.raw_video_url ?? '').trim() ||
      firstVideoUrlInText(rawInput);
    const publishedAt = parseRawPublishedIso(rawInput);
    const updatedAt = d?.updated_at ?? '';
    const createdAt = d?.created_at ?? '';
    return { url, label, rawImg, rawVideo, publishedAt, updatedAt, createdAt };
  }, [drafts, selectedId, rawInput]);

  const previewVideoUrl = useMemo(() => {
    const d = drafts.find((x) => x.id === selectedId);
    return (
      ((d as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null })?.video_url ?? '').trim() ||
      ((d as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null })?.raw_video_url ?? '').trim() ||
      firstVideoUrlInText(rawInput)
    );
  }, [drafts, selectedId, rawInput]);

  const eliteCardCaption = useMemo(() => {
    if (summary.trim()) return polishDisplayText(summary.trim());
    const d = drafts.find((x) => x.id === selectedId);
    return buildInsightCaption({
      raw_input: rawInput || d?.raw_input || null,
      editorial_content: (body || d?.editorial_content || '').trim() || null,
      editorial_body: (body || d?.editorial_body || '').trim() || null,
      editorial_title: (title || d?.editorial_title || '').trim() || null,
    });
  }, [drafts, selectedId, rawInput, title, body, summary]);

  const cardHeadlineDisplay = useMemo(() => {
    const h = (socialHeadline || title).trim();
    return sanitizeCardHeadline(polishDisplayText(h));
  }, [title, socialHeadline]);

  const stripSourceLabel = useMemo(() => {
    const d = drafts.find((x) => x.id === selectedId);
    return shortSourceForStrip(rawInput || d?.raw_input || null, d?.source_label ?? null, (d?.source_url ?? '').trim() || null);
  }, [drafts, selectedId, rawInput]);

  const stripPreviewFontPx = useMemo(() => {
    const st = getEliteStripLayout(stripSourceLabel);
    return Math.max(6, Math.min(11, st.srcFs * (360 / 1080) * 0.98));
  }, [stripSourceLabel]);

  const triggerSocialFactory = useCallback(async () => {
    if (!accessToken || autoSocialBusyRef.current) return;
    autoSocialBusyRef.current = true;
    try {
      await fetch('/api/generate-social-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ limit: 64 }),
      });
    } catch {
      /* sessiz */
    } finally {
      autoSocialBusyRef.current = false;
    }
  }, [accessToken]);

  const autoGenerateAppOutput = useCallback(async (d: NewsDraftRow) => {
    if (!accessToken || !admin?.id) return;
    if (autoAiInFlightRef.current.has(d.id)) return;
    const ext = d as NewsDraftRow & { editorial_content?: string | null; raw_content?: string | null };
    const rawText = (ext.raw_input ?? '').trim();
    if (!rawText) return;
    const existingElite = (ext.editorial_content ?? ext.editorial_body ?? '').trim();
    if (existingElite.length >= 28 && d.status !== 'awaiting_edit') return;
    autoAiInFlightRef.current.add(d.id);
    try {
      const res = await fetch('/api/ai-editorial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ rawText }),
      });
      if (!res.ok) return;
      const text = await res.text();
      const j = text
        ? (JSON.parse(text) as {
            title?: string;
            summary?: string;
            appSummary?: string;
            socialHeadline?: string;
            body?: string;
            imageUrl?: string;
            imageAlternatives?: string[];
          })
        : {};
      const nextTitle = polishDisplayText(j.title);
      const nextApp = polishDisplayText(String(j.appSummary ?? j.summary ?? '').trim());
      const nextSummary = polishDisplayText(String(j.summary ?? '').trim());
      const nextSocial = polishDisplayText(String(j.socialHeadline ?? '').trim()) || nextTitle;
      const nextBody = polishDisplayText(j.body);
      const rc = extractRawContentFromWire(rawText) || ext.raw_content || '';
      const eliteOk = Boolean(nextBody.trim()) && nextBody.trim().length >= 28 && !editorialLooksLikeVerbatim(rc, nextBody);
      const appLine =
        nextApp.trim() || nextSummary.trim() || (eliteOk ? nextBody.trim().slice(0, 400) : nextBody.trim().slice(0, 400));
      const socLine = (nextSocial.trim() || nextTitle.trim() || '').trim();
      const patch = {
        editorial_title: nextTitle.trim() ? sanitizeDbText(nextTitle.trim()) : null,
        editorial_summary: appLine ? sanitizeDbText(appLine) : null,
        app_summary: appLine ? sanitizeDbText(appLine) : null,
        social_headline: socLine ? sanitizeDbText(socLine) : null,
        editorial_body: eliteOk ? sanitizeDbText(nextBody.trim()) : null,
        editorial_content: eliteOk ? sanitizeDbText(nextBody.trim()) : null,
        image_url:
          typeof j.imageUrl === 'string' && j.imageUrl.trim()
            ? sanitizeDbText(normalizeUtf8Text(j.imageUrl).trim())
            : d.image_url ?? null,
        image_alternatives_json: parseAlternatives(j.imageAlternatives),
        status: eliteOk ? ('ready' as const) : ('awaiting_edit' as const),
      };
      await supabase.from('news_drafts').update(patch).eq('id', d.id);
      await triggerSocialFactory();
      if (selectedIdRef.current === d.id) {
        setTitle(nextTitle);
        setSummary(nextApp.trim() || nextSummary || '');
        setSocialHeadline(nextSocial);
        setBody(eliteOk ? nextBody : '');
        setImageAlternatives(parseAlternatives(j.imageAlternatives));
      }
      void loadDrafts();
    } catch {
      /* sessiz */
    } finally {
      autoAiInFlightRef.current.delete(d.id);
    }
  }, [accessToken, admin?.id, loadDrafts, triggerSocialFactory]);

  useEffect(() => {
    const current = drafts.find((x) => x.id === selectedId);
    if (!current) return;
    void Promise.all([triggerSocialFactory(), autoGenerateAppOutput(current)]);
  }, [selectedId, drafts, triggerSocialFactory, autoGenerateAppOutput]);

  const downloadVisualForSelected = useCallback(async () => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      try {
        await document.fonts.ready;
      } catch {
        /* yine de çiz */
      }
    }
    const current = drafts.find((x) => x.id === selectedId);
    if (!current) return;
    const cardTitle = sanitizeCardHeadline(
      polishDisplayText((socialHeadline || title || current.editorial_title || '').replace(/\s+/g, ' ').trim() || 'Haber'),
    );
    const summaryText = buildInsightCaption({
      raw_input: rawInput || current.raw_input,
      editorial_content: (body || current.editorial_content || '').trim() || null,
      editorial_body: (body || current.editorial_body || '').trim() || null,
      editorial_title: (title || current.editorial_title || '').trim() || null,
    });
    const source = shortSourceForStrip(
      rawInput || current.raw_input,
      current.source_label,
      (current.source_url ?? '').trim() || null,
    );
    const cat = (category || current.category || 'gundem').toUpperCase();
    const bgUrl = (imageUrl || current.raw_image_url || current.image_url || '').trim();
    const videoUrl =
      (((current as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null }).video_url ?? '').trim() ||
        ((current as NewsDraftRow & { video_url?: string | null; raw_video_url?: string | null }).raw_video_url ?? '').trim() ||
        firstVideoUrlInText(rawInput || current.raw_input || ''));
    const logoDataUri =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABmJLR0QA/wD/AP+gvaeTAAAB+0lEQVR4nO2aMU7DMBBF30Qh5A6UkJDiBMoJcQJ0AiVxAqWkgIXiBDgBdKQ4gXICJ7ABOwFNR2k9jR0n7eQ2nUj7k+y7f5fJb8xQ3wV5q6WqAABQf5Kk6VYv6p5i7rQfS9L0x4TQ4f4VfD6f8f6M4w2fQ9+3QWJm8gA5N0Qm3h8Yq8QmQkM2w5r2x3oS8f3iKJ1z9w2R7YfGk0b6m4h3n4e3VtWz5FQ4TQ3yA3rN0zPj1v0vJ4o3L3g6gJf8V8Rr0k8qj8wM8Qx8q3Y0k8nQ9d1vQ0r9nPp4xvWm0m0yZJp9M8b9fD2j9sG7YI5Zl6vV7f8Yz5wLwQx8f3g2kQKJxO3x7Yk4m4z2QqFQ3d3d2m+Xy+WmL8k8m0z8m4S0m4A8r5fL5fH4n8qz8fD3i7fYx0j8j8fD0D0B5Jk6nQ6fQ3d3d0v8gV6vV6vY8wz6fD4fB4P4j+q3w8x8fH0fQfQFVVVfW3b9+ePn36dPny5cvHjx8/fvy4fPny5cvHjx8/fvy4fPny5cvHjz8A7W8e8mF0A2sAAAAASUVORK5CYII=';
    try {
      if (videoUrl) {
        const mime = pickSupportedVideoMime();
        if (!mime) throw new Error('Tarayıcı video kaydı desteklemiyor.');
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.src = videoUrl;
        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Video yüklenemedi.'));
          };
          const cleanup = () => {
            video.removeEventListener('loadedmetadata', onLoaded);
            video.removeEventListener('error', onErr);
          };
          video.addEventListener('loadedmetadata', onLoaded);
          video.addEventListener('error', onErr);
        });

        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas olusturulamadi.');
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_500_000 });
        const chunks: Blob[] = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        const done = new Promise<Blob>((resolve, reject) => {
          rec.onerror = () => reject(new Error('Video kaydi basarisiz.'));
          rec.onstop = () => {
            const out = new Blob(chunks, { type: mime });
            if (out.size < 64) reject(new Error('Video olusturulamadi.'));
            else resolve(out);
          };
        });

        await video.play();
        rec.start(100);
        const maxDur = Math.min(18, Math.max(6, Number.isFinite(video.duration) ? video.duration : 10));
        const start = performance.now();
        await new Promise<void>((resolve) => {
          const draw = async () => {
            const elapsed = (performance.now() - start) / 1000;
            const finished = video.paused || video.ended || elapsed >= maxDur;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const scale = Math.max(canvas.width / Math.max(video.videoWidth, 1), canvas.height / Math.max(video.videoHeight, 1));
            const w = video.videoWidth * scale;
            const h = video.videoHeight * scale;
            const x = (canvas.width - w) / 2;
            const y = (canvas.height - h) / 2;
            ctx.drawImage(video, x, y, w, h);
            await paintEliteOverlay(ctx, {
              cardTitle,
              summaryText: summaryText || 'Haber özeti hazırlanıyor.',
              source,
              category: cat,
              logoDataUri,
            });
            if (finished) {
              resolve();
              return;
            }
            requestAnimationFrame(() => void draw());
          };
          void draw();
        });
        video.pause();
        rec.stop();
        const blob = await done;
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const fileName = `NABIZ_ELITE_ICERIK_${current.id}.${ext}`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return;
      }

      const fileName = `NABIZ_ELITE_ICERIK_${current.id}.jpg`;
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas olusturulamadi.');
      await paintEliteSocialCard(ctx, {
        cardTitle,
        summaryText: summaryText || 'Haber özeti hazırlanıyor.',
        source,
        category: cat,
        bgUrl,
        logoDataUri,
      });
      console.info(
        '[Elite kart] JPG: paintEliteSocialCard bitti — arka plan smartcrop.js (SmartCrop) + yüz odaklı kırpma API ile işlendi.',
      );
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('JPG olusturulamadi.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Görsel indirilemedi.');
    }
  }, [drafts, selectedId, title, socialHeadline, body, category, imageUrl, rawInput]);

  const newDraft = () => {
    setSelectedId(null);
    setRawInput('');
    setTitle('');
    setSummary('');
    setSocialHeadline('');
    setBody('');
    setCategory('gundem');
    setImageUrl('');
    setImageAlternatives([]);
    setIsBreaking(false);
    setShowPolling(true);
    setMsg('');
  };

  const saveDraft = async () => {
    if (!admin) return;
    setMsg('');
    const current = drafts.find((x) => x.id === selectedId);
    const parsedUrl = parseKaynakUrl(rawInput);
    const parsedLabel = parseBracketSourceLabel(rawInput);
    const parsedPublishedAt = parseRawPublishedIso(rawInput);
    const rcWire = extractRawContentFromWire(rawInput) || (current as NewsDraftRow)?.raw_content || '';
    const row = {
      raw_input: sanitizeDbText(rawInput),
      raw_content: rcWire.trim() ? sanitizeDbText(rcWire.trim()) : null,
      published_at: parsedPublishedAt || current?.published_at || null,
      editorial_title: title.trim() ? sanitizeDbText(title.trim()) : null,
      editorial_summary: summary.trim() ? sanitizeDbText(summary.trim()) : null,
      app_summary: summary.trim() ? sanitizeDbText(summary.trim()) : null,
      social_headline: socialHeadline.trim() ? sanitizeDbText(socialHeadline.trim()) : null,
      editorial_body: body.trim() ? sanitizeDbText(body.trim()) : null,
      editorial_content: body.trim() ? sanitizeDbText(body.trim()) : null,
      image_url: imageUrl.trim() ? sanitizeDbText(imageUrl.trim()) : null,
      category,
      source_url: (parsedUrl || current?.source_url || '').trim() || null,
      source_label: (current?.source_label ?? '').trim() || parsedLabel || null,
      raw_image_url: (current?.raw_image_url ?? '').trim() || firstImageUrlInText(rawInput) || null,
      raw_video_url:
        ((current as NewsDraftRow & { raw_video_url?: string | null })?.raw_video_url ?? '').trim() ||
        firstVideoUrlInText(rawInput) ||
        null,
      image_alternatives_json: imageAlternatives,
    };
    if (selectedId) {
      // Güncellemede status dokunma: yayınlanmış taslağı yanlışlıkla 'draft'a düşürme.
      const { error } = await supabase.from('news_drafts').update(row).eq('id', selectedId);
      if (error) setMsg(error.message);
      else setMsg('Taslak kaydedildi.');
    } else {
      const { data, error } = await supabase
        .from('news_drafts')
        .insert({ ...row, status: 'draft' as const, created_by: admin.id })
        .select('id')
        .single();
      if (error) setMsg(error.message);
      else {
        setSelectedId(data.id);
        setMsg('Taslak oluşturuldu.');
      }
    }
    void loadDrafts();
  };

  const handleSearchStockImages = async () => {
    if (!accessToken) {
      setMsg('Alternatif görsel için oturum gerekli.');
      return;
    }
    const q = (title.trim() || summary.trim() || parseBracketSourceLabel(rawInput) || '').trim();
    if (q.length < 2) {
      setMsg('Arama için başlık / özet veya köşeli kaynak etiketi girin.');
      return;
    }
    setBusyStockImages(true);
    setMsg('Stok görseller aranıyor (Unsplash / Pexels API)…');
    try {
      const res = await fetch('/api/image-alternatives', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ query: q }),
      });
      const text = await res.text();
      let parsed: { ok?: boolean; urls?: string[]; error?: string };
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        setMsg('Alternatif görsel yanıtı çözülemedi.');
        return;
      }
      if (!res.ok || !parsed.ok || !Array.isArray(parsed.urls)) {
        setMsg(parsed.error ?? `Stok arama başarısız (${res.status}).`);
        return;
      }
      const merged = [...new Set([...parsed.urls, imageUrl].filter(Boolean))].slice(0, 6);
      setImageAlternatives(merged.slice(0, 3));
      if (parsed.urls[0]) setImageUrl(parsed.urls[0]);
      setMsg(`Stok API: ${parsed.urls.length} görsel getirildi.`);
      await loadDrafts();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Stok görsel ağı hatası');
    } finally {
      setBusyStockImages(false);
    }
  };

  const handleAiEdit = async () => {
    if (!accessToken) {
      setMsg('Oturum anahtarı yok.');
      return;
    }
    setBusyAi(true);
    setMsg('');
    console.info('[AI Düzenle] POST /api/ai-editorial (runAiEditorial → pırlanta özet)');
    try {
      const res = await fetch('/api/ai-editorial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ rawText: rawInput }, (_k, v) =>
          typeof v === 'string' ? v.replace(/\u0000/g, '') : v,
        ),
      });
      const text = await res.text();
      let j: {
        title?: string;
        summary?: string;
        appSummary?: string;
        socialHeadline?: string;
        body?: string;
        imageUrl?: string;
        imageAlternatives?: string[];
        error?: string;
      };
      try {
        j = text ? (JSON.parse(text) as typeof j) : {};
      } catch {
        setMsg(
          res.ok
            ? 'Sunucu geçerli JSON dönmedi (muhtemelen HTML veya boş gövde).'
            : `AI uç noktası yanıtı çözülemedi (${res.status}). Geliştirme sunucusunu yeniden başlatın; .env içinde SUPABASE_SERVICE_ROLE_KEY ve OPENAI_API_KEY olduğundan emin olun.`,
        );
        return;
      }
      if (!res.ok) {
        const errLine = j.error ?? `AI isteği başarısız (${res.status})`;
        console.error('[AI Düzenle] API hata:', res.status, errLine);
        setMsg(errLine);
        return;
      }
      const nextTitle = polishDisplayText(j.title);
      const nextAppSummary = polishDisplayText(String(j.appSummary ?? j.summary ?? '').trim());
      const nextSummaryWire = polishDisplayText(String(j.summary ?? '').trim());
      const nextBody = polishDisplayText(j.body);
      const nextSocialHl =
        polishDisplayText(String(j.socialHeadline ?? '').trim()) || nextTitle;
      const nextImg =
        typeof j.imageUrl === 'string' && j.imageUrl.trim() ? normalizeUtf8Text(j.imageUrl).trim() : '';
      const alternatives =
        Array.isArray(j.imageAlternatives)
          ? j.imageAlternatives.map((u) => normalizeUtf8Text(String(u ?? '')).trim()).filter(Boolean).slice(0, 3)
          : [];

      setTitle(nextTitle);
      setSummary(
        nextAppSummary ||
          nextSummaryWire ||
          buildInsightCaption({ raw_input: rawInput, editorial_body: nextBody, editorial_title: nextTitle }),
      );
      setSocialHeadline(nextSocialHl);
      setBody(nextBody);
      if (nextImg) setImageUrl(nextImg);
      setImageAlternatives([...new Set([nextImg, ...alternatives].filter(Boolean))].slice(0, 3));

      const curPre = drafts.find((x) => x.id === selectedId);
      const rcAi =
        extractRawContentFromWire(rawInput) || ((curPre as NewsDraftRow)?.raw_content ?? '').trim() || '';
      const eliteOk =
        Boolean(nextBody.trim()) &&
        nextBody.trim().length >= 28 &&
        !editorialLooksLikeVerbatim(rcAi, nextBody);

      const appLinePersist =
        nextAppSummary.trim() ||
        nextSummaryWire.trim() ||
        (eliteOk ? nextBody.trim().slice(0, 400) : nextBody.trim().slice(0, 400));
      const socHlPersist = (nextSocialHl.trim() || nextTitle.trim() || '').trim();

      if (admin) {
        const cur = curPre;
        const pUrl = (parseKaynakUrl(rawInput) || cur?.source_url || '').trim() || null;
        const pLabel =
          (parseBracketSourceLabel(rawInput) || (cur?.source_label ?? '').trim() || '').trim() || null;
        const patch = {
          raw_input: sanitizeDbText(rawInput),
          raw_content: rcAi.trim() ? sanitizeDbText(rcAi.trim()) : null,
          published_at: parseRawPublishedIso(rawInput) || (cur as NewsDraftRow)?.published_at || null,
          editorial_title: nextTitle.trim() ? sanitizeDbText(nextTitle.trim()) : null,
          editorial_summary: appLinePersist ? sanitizeDbText(appLinePersist) : null,
          app_summary: appLinePersist ? sanitizeDbText(appLinePersist) : null,
          social_headline: socHlPersist ? sanitizeDbText(socHlPersist) : null,
          editorial_body: eliteOk ? sanitizeDbText(nextBody.trim()) : null,
          editorial_content: eliteOk ? sanitizeDbText(nextBody.trim()) : null,
          image_url: nextImg ? sanitizeDbText(nextImg) : null,
          image_alternatives_json: alternatives,
          category,
          source_url: pUrl,
          source_label: pLabel,
          raw_image_url: (cur?.raw_image_url ?? '').trim() || firstImageUrlInText(rawInput) || null,
          raw_video_url:
            ((cur as NewsDraftRow & { raw_video_url?: string | null })?.raw_video_url ?? '').trim() ||
            firstVideoUrlInText(rawInput) ||
            null,
          status: eliteOk ? ('ready' as const) : ('awaiting_edit' as const),
        };
        if (selectedId) {
          const { error: pe } = await supabase.from('news_drafts').update(patch).eq('id', selectedId);
          if (pe) {
            setMsg(
              `AI metni forma yansıdı fakat taslak kaydı güncellenemedi: ${pe.message}\nKaydet ile tekrar deneyin.`,
            );
            setBusyAi(false);
            return;
          }
        } else {
          const { data: ins, error: ie } = await supabase
            .from('news_drafts')
            .insert({
              ...patch,
              created_by: admin.id,
            })
            .select('id')
            .single();
          if (ie) {
            setMsg(
              `AI metni forma yansıdı fakat yeni taslak oluşturulamadı: ${ie.message}\n(public.users kaydı veya RLS kontrol edin.)`,
            );
            setBusyAi(false);
            return;
          }
          if (ins?.id) setSelectedId(ins.id as string);
        }
      }

      if (admin) {
        if (!eliteOk) {
          setBody('');
          setSummary(appLinePersist || nextAppSummary || nextSummaryWire || '');
          setMsg('AI çıktısı orijinal metinle çok yakın veya yetersiz; pırlanta özet DB’de tazelendi, gövde düzenlenmeyi bekliyor.');
        } else {
          setMsg(
            typeof j.imageUrl === 'string' && j.imageUrl.trim()
              ? 'AI düzenlemesi tamamlandı ve taslak kaydına yazıldı.'
              : 'AI düzenlemesi tamamlandı ve taslak kaydına yazıldı. (Görsel için UNSPLASH_ACCESS_KEY ekleyin.)',
          );
        }
      } else {
        setMsg(
          eliteOk
            ? typeof j.imageUrl === 'string' && j.imageUrl.trim()
              ? 'AI düzenlemesi tamamlandı (oturum yok — Kaydet ile panele yazın).'
              : 'AI düzenlemesi tamamlandı (oturum yok — Kaydet ile panele yazın).'
            : 'AI çıktısı orijinal metinle çok yakın veya yetersiz.',
        );
      }
      await loadDrafts();
    } catch (e) {
      console.error('[AI Düzenle] istisna:', e);
      setMsg(e instanceof Error ? e.message : 'Ağ hatası');
    } finally {
      setBusyAi(false);
    }
  };

  /** Taslağı `news`e taşır; sunucu SERVICE_ROLE + admin JWT doğrular. */
  const handlePublish = async () => {
    if (!selectedId) {
      setMsg('Yayın için listeden aktif bir taslak seçin.');
      return;
    }
    if (!accessToken) {
      setMsg('Yayın için oturum gerekli; çıkış yapıp yeniden girin.');
      return;
    }
    const selectedDraft = drafts.find((d) => d.id === selectedId);
    if (!selectedDraft) {
      setMsg('Seçili taslak bulunamadı. Listeyi yenileyip tekrar deneyin.');
      return;
    }
    const wireBody =
      body.trim() ||
      extractRawContentFromWire(rawInput)?.trim() ||
      String((selectedDraft as NewsDraftRow & { editorial_body?: string }).editorial_body ?? '').trim() ||
      String((selectedDraft as NewsDraftRow & { raw_content?: string }).raw_content ?? '').trim() ||
      '';
    if (!title.trim() || wireBody.trim().length < 24) {
      setMsg('Yayın için başlık ve en az ~24 karakter gövde gerekli (form, tel metni veya ham içerik).');
      return;
    }
    setBusyPub(true);
    setMsg('Yayınlanıyor…');
    const wireUrl =
      ((selectedDraft.source_url ?? '').trim() || parseKaynakUrl(rawInput).trim() || '').trim() || null;

    const draftApp =
      String(selectedDraft.app_summary ?? '').trim() || String(selectedDraft.editorial_summary ?? '').trim();
    const draftSoc = String(selectedDraft.social_headline ?? '').trim();
    const appLineOut = (summary.trim() || draftApp || wireBody.trim().slice(0, 280)).trim();
    const socLineOut = (socialHeadline.trim() || draftSoc || title.trim()).trim();

    const newsPayload = {
      title: sanitizeDbText(title.trim()),
      summary: summary.trim()
        ? sanitizeDbText(summary.trim())
        : appLineOut
          ? sanitizeDbText(appLineOut.slice(0, 400))
          : null,
      content: sanitizeDbText(wireBody.trim()),
      category,
      image_url: imageUrl.trim() ? sanitizeDbText(imageUrl.trim()) : null,
      is_breaking: isBreaking,
      show_polling: showPolling,
      published_at: new Date().toISOString(),
      app_summary: sanitizeDbText(appLineOut.slice(0, 520)),
      social_headline: sanitizeDbText(socLineOut.slice(0, 220)),
      ...(wireUrl ? { source_url: sanitizeDbText(wireUrl) } : {}),
    };

    const linkedId = (selectedDraft.published_news_id ?? '').trim() || null;

    console.info('[YAYINLA] Başladı', {
      draftId: selectedId,
      adminSession: Boolean(admin?.id),
      supabaseHost: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/^https?:\/\//, '').split('/')[0],
    });

    let res: Response;
    try {
      await supabase.auth.refreshSession().catch(() => {});
      res = await publishNewsWithFreshSession({
        draftId: selectedId,
        publishedNewsId: linkedId,
        news: newsPayload,
      });
    } catch (e) {
      console.error('[YAYINLA] fetch istisna:', e);
      setMsg(e instanceof Error ? e.message : 'Yayın ağı hatası');
      setBusyPub(false);
      return;
    }

    const text = await res.text();
    let j: { ok?: boolean; newsId?: string; draftLinked?: boolean; error?: string };
    try {
      j = text ? (JSON.parse(text) as typeof j) : {};
    } catch {
      console.error('[YAYINLA] JSON parse yok; ham gövde:', text?.slice(0, 400));
      setMsg(res.ok ? 'Yayın yanıtı çözülemedi.' : `Yayın başarısız (${res.status}).`);
      setBusyPub(false);
      return;
    }

    if (!res.ok || !j.ok || !j.newsId) {
      console.error('[YAYINLA] Başarısız', { status: res.status, body: j });
      setMsg(j.error ?? `Yayın başarısız (${res.status}).`);
      setBusyPub(false);
      return;
    }

    console.info('[YAYINLA] Tamam', { newsId: j.newsId, draftLinked: j.draftLinked });
    setBusyPub(false);
    if (j.draftLinked === false) {
      setMsg(
        `Haber yayına alındı (id: ${j.newsId}) fakat taslak satırı silinemedi. Listeyi yenileyip tekrar deneyin.`,
      );
    } else {
      setMsg('Haber yayına alındı; yayındaki listeye yönlendiriliyorsunuz.');
    }
    await loadDrafts();
    navigate(`/yayindaki-haberler?news=${encodeURIComponent(j.newsId)}`);
  };

  return (
    <div className="flex min-h-full flex-col border-b border-[rgba(255,255,255,0.14)] bg-black lg:flex-row">
      <section className="w-full border-b border-[rgba(255,255,255,0.14)] lg:w-[280px] lg:border-b-0 lg:border-r">
        <header className="border-b border-[rgba(255,255,255,0.14)] px-5 py-4">
          <h1 className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#8f8f8f]">Taslaklar</h1>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-[#4a4a4a]">
            Realtime haber: {newsPulse}
          </p>
        </header>
        <div className="flex gap-0 border-b border-[rgba(255,255,255,0.14)] p-2">
          <button
            type="button"
            onClick={newDraft}
            className="flex-1 border border-[rgba(255,255,255,0.18)] bg-black py-2 font-mono text-[9px] uppercase tracking-[0.15em] text-[#9a9a9a] hover:border-[rgba(255,255,255,0.3)]"
          >
            Yeni
          </button>
          <button
            type="button"
            onClick={() => void saveDraft()}
            className="flex-1 border border-[rgba(255,255,255,0.18)] border-l-0 bg-black py-2 font-mono text-[9px] uppercase tracking-[0.15em] text-[#9a9a9a] hover:border-[rgba(255,255,255,0.3)]"
          >
            Kaydet
          </button>
        </div>
        <ul className="max-h-[40vh] overflow-auto lg:max-h-none">
          {drafts.length === 0 ? (
            <li className="px-4 py-6 font-sans text-[12px] leading-relaxed text-[#5c5c5c]">
              Haber bekleniyor
            </li>
          ) : (
            drafts.map((d) => (
              <li key={d.id} className="border-b border-[rgba(255,255,255,0.08)]">
                <button
                  type="button"
                  onClick={() => openDraft(d)}
                  className={`w-full px-4 py-3 text-left font-sans text-[11px] font-medium leading-snug tracking-tight ${
                    selectedId === d.id ? 'bg-[#0a0a0a] text-[#d6d6d6]' : 'text-[#5a5a5a] hover:bg-[#060606]'
                  }`}
                >
                  {normalizeUtf8Text(d.editorial_title || d.raw_input || '—').slice(0, 56)}
                  <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.12em] text-[#454545]">
                    {normalizeUtf8Text(d.status)} · {normalizeUtf8Text(d.category)}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="flex-1 px-6 py-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="wire-font-force flex flex-col overflow-hidden rounded-sm border border-[rgba(255,255,255,0.16)] bg-[#030303] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.1)] px-4 py-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.28em] text-[#9a9a9a]">Wire · Inter</span>
              <span className="font-sans text-[10px] text-[#5a5a5a]">Şeffaf kaynak odası</span>
            </div>
            <div className="grid gap-3 border-b border-[rgba(255,255,255,0.08)] px-4 py-4 font-sans text-[12px] text-[#b4b4b4]">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6b6b6b]">Kaynak</p>
                <p className="mt-1 font-sans text-[16px] font-bold tracking-tight text-[#f1f1f1]">
                  [{normalizeUtf8Text(wireRoom.label) || 'KAYNAK YOK'}] - [GİRİŞ SAATİ: {formatTrTime(normalizeUtf8Text(wireRoom.publishedAt) || normalizeUtf8Text(wireRoom.updatedAt))}]
                </p>
                {wireRoom.url ? (
                  <a
                    href={normalizeUtf8Text(wireRoom.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block max-w-full break-all text-[11px] text-[#7eb8ff] underline decoration-[rgba(126,184,255,0.35)] underline-offset-2"
                  >
                    {normalizeUtf8Text(wireRoom.url)}
                  </a>
                ) : (
                  <p className="mt-1 text-[11px] text-[#5a5a5a]">URL yok (ham metinde `Kaynak:` satırı aranır).</p>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-[rgba(255,255,255,0.08)] bg-black/40 px-3 py-2">
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-[#5f5f5f]">Yayın</p>
                  <p className="mt-1 tabular-nums text-[12px] text-[#c8c8c8]">
                    {formatTrIso(normalizeUtf8Text(wireRoom.publishedAt) || normalizeUtf8Text(wireRoom.createdAt))}
                  </p>
                </div>
                <div className="rounded border border-[rgba(255,255,255,0.08)] bg-black/40 px-3 py-2">
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-[#5f5f5f]">Son güncelleme</p>
                  <p className="mt-1 tabular-nums text-[12px] text-[#c8c8c8]">{formatTrIso(normalizeUtf8Text(wireRoom.updatedAt))}</p>
                </div>
              </div>
            </div>
            {wireRoom.rawImg ? (
              <div className="border-b border-[rgba(255,255,255,0.08)] px-4 py-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6b6b6b]">Ham görsel (cam)</p>
                <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <img
                    src={normalizeUtf8Text(wireRoom.rawImg)}
                    alt="Kaynak ham görsel"
                    className="max-h-[min(52vh,420px)] w-full object-contain"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            ) : null}
            {wireRoom.rawVideo ? (
              <div className="border-b border-[rgba(255,255,255,0.08)] px-4 py-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6b6b6b]">Ham video (kaynak)</p>
                <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-black/50 p-1">
                  <video
                    src={normalizeUtf8Text(wireRoom.rawVideo)}
                    className="max-h-[min(52vh,420px)] w-full object-contain"
                    controls
                    muted
                    playsInline
                    preload="metadata"
                  />
                </div>
              </div>
            ) : null}
            <div className="flex flex-1 flex-col p-4">
              <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6b6b6b]">İstihbarat Akışı</label>
              <p className="mt-1 font-sans text-[11px] leading-relaxed text-[#6a6a6a]">
                Kaynaktan gelen tüm paragraflar (UTF-8 normalleştirilmiş ham metin).
              </p>
              <div className="mt-3 max-h-[460px] min-h-[220px] overflow-auto border border-[rgba(255,255,255,0.12)] bg-black/60 px-3 py-3 font-sans text-[14px] leading-[1.72] tracking-[0.004em] text-[#d0d0d0]">
                <div className="whitespace-pre-wrap">{polishDisplayText(rawInput) || 'Ham haber metni bekleniyor.'}</div>
              </div>
              <div className="mt-4 flex flex-wrap gap-0 border border-[rgba(255,255,255,0.18)]">
                <button
                  type="button"
                  disabled={busyAi}
                  onClick={() => void handleAiEdit()}
                  className="border-r border-[rgba(255,255,255,0.18)] bg-black px-4 py-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#a5a5a5] hover:text-[#e0e0e0] disabled:opacity-40"
                >
                  {busyAi ? '…' : 'AI Düzenle'}
                </button>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as (typeof categories)[number])}
                  className="min-w-[120px] flex-1 border-0 bg-black px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8a8a8a] outline-none"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Nabız görsel URL (AI veya manuel)"
                className="mt-3 w-full border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#8a8a8a] outline-none focus:border-[rgba(255,255,255,0.28)]"
              />
              <button
                type="button"
                disabled={busyStockImages || !accessToken}
                onClick={() => void handleSearchStockImages()}
                className="mt-2 w-full border border-[rgba(212,175,55,0.35)] bg-black py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[#c9a227] hover:border-[rgba(212,175,55,0.55)] disabled:opacity-40"
              >
                {busyStockImages ? '…' : 'Alternatif görsel ara (Unsplash / Pexels API)'}
              </button>
              {imageAlternatives.length ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {imageAlternatives.map((u, i) => (
                    <button
                      key={`${u}-${i}`}
                      type="button"
                      onClick={() => setImageUrl(u)}
                      className={`overflow-hidden rounded border ${
                        imageUrl === u ? 'border-[#d7bf7a]' : 'border-[rgba(255,255,255,0.14)]'
                      }`}
                      title={`Alternatif ${i + 1}`}
                    >
                      <img src={u} alt={`Alternatif ${i + 1}`} className="h-20 w-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="flex items-center gap-2 border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#a9a9a9]">
                  <input
                    type="checkbox"
                    checked={isBreaking}
                    onChange={(e) => setIsBreaking(e.target.checked)}
                  />
                  Flash (son dakika)
                </label>
                <label className="flex items-center gap-2 border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#a9a9a9]">
                  <input
                    type="checkbox"
                    checked={showPolling}
                    onChange={(e) => setShowPolling(e.target.checked)}
                  />
                  Taraf seç açık
                </label>
              </div>
            </div>
          </div>

          <div className="nabiz-font nabiz-font-force flex flex-col overflow-hidden rounded-sm border border-[rgba(255,255,255,0.16)] bg-[#050505] shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.1)] px-4 py-3">
              <span className="font-editorial text-[15px] tracking-wide text-[#d8d0c4]">Nabız · EB Garamond</span>
              <span className="font-sans text-[10px] text-[#5a5a5a]">Editoryal önizleme</span>
            </div>
            <p className="border-b border-[rgba(255,255,255,0.06)] px-4 py-2 font-sans text-[11px] text-[#6f6f6f]">
              Derin editoryal rewrite; çok paragraflı Nabız makalesi ve dergi mizanpajı.
            </p>
            <div className="flex-1 space-y-4 p-4">
              <div className="rounded-md border border-[rgba(255,255,255,0.12)] bg-[#04070d] p-3">
                <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[#8e8e8e]">Elite Kart Önizleme</p>
                <div className="relative mx-auto aspect-[4/5] w-full max-w-[360px] overflow-hidden rounded-[18px] border border-[rgba(168,168,170,0.6)] bg-black">
                  {previewVideoUrl ? (
                    <video
                      src={previewVideoUrl}
                      className="absolute inset-0 h-full w-full object-cover [object-position:center_center]"
                      style={{ objectFit: 'cover', objectPosition: 'center center' }}
                      muted
                      autoPlay
                      loop
                      playsInline
                      preload="metadata"
                    />
                  ) : imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Elite sosyal kart önizleme"
                      className="absolute inset-0 h-full w-full object-cover [object-position:center_center]"
                      style={{ objectFit: 'cover', objectPosition: 'center center' }}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/40 to-black/90" />
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#0b0f17]/95 to-[#141a24]/70"
                    style={{ width: STRIP_PREVIEW_W }}
                  />
                  <div className="absolute left-2 top-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#7a869f] bg-[#07111f]">
                    <img src="/branding/image_f27d1e.png" alt="NBZ" className="h-8 w-8 object-contain" />
                  </div>
                  <div
                    className="absolute bottom-[0.7%] left-0 top-[3.56%] flex flex-col items-center justify-between py-2"
                    style={{ width: STRIP_PREVIEW_W }}
                  >
                    <span className="mt-8 h-2.5 w-2.5 rounded-full bg-[#e02e2e] shadow-[0_0_8px_rgba(224,46,46,0.65)]" />
                    <div className="h-px w-[68%] bg-[rgba(160,168,184,0.38)]" />
                    <span className="-rotate-90 flex shrink-0 items-center gap-1 text-[9px] font-semibold leading-none tracking-[0.2em] text-white">
                      <svg className="h-3 w-2 shrink-0 text-[#e4e8ef]" viewBox="0 0 16 22" aria-hidden>
                        <path
                          fill="currentColor"
                          d="M8 22C5.5 17 1 10.5 1 6.5 1 3 4 0 8 0s7 3 7 6.5c0 4-4.5 10.5-7 15.5z"
                        />
                      </svg>
                      TÜRKİYE
                    </span>
                    <div className="h-px w-[68%] bg-[rgba(160,168,184,0.38)]" />
                    <span
                      className="-rotate-90 flex shrink-0 items-center gap-1 whitespace-nowrap font-medium leading-none tracking-[0.06em] text-[#e8ecf3]"
                      style={{ fontSize: `${stripPreviewFontPx}px` }}
                    >
                      <svg className="h-2.5 w-3 shrink-0 text-[#c5cad8]" viewBox="0 0 20 16" fill="none" aria-hidden>
                        <rect x="2" y="2.5" width="16" height="12" stroke="currentColor" strokeWidth="1.2" rx="0.5" />
                        <path stroke="currentColor" strokeWidth="1.2" d="M4 6.5h12M4 9.5h10" />
                      </svg>
                      {stripSourceLabel}
                    </span>
                    <div className="h-px w-[68%] bg-[rgba(160,168,184,0.38)]" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 px-6 pb-5" style={{ paddingLeft: CONTENT_PREVIEW_INSET }}>
                    <div className="mb-2 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#e02e2e] shadow-[0_0_8px_rgba(224,46,46,0.65)]" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#e02e2e]">{category.toUpperCase()}</span>
                    </div>
                    <h3
                      className="line-clamp-3 text-[20px] font-bold leading-snug text-white md:text-[22px]"
                      style={{ fontFamily: '"EB Garamond", Garamond, serif' }}
                    >
                      {cardHeadlineDisplay || '—'}
                    </h3>
                    <p
                      className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-[#eceef2] md:text-[15px]"
                      style={{ fontFamily: '"EB Garamond", Garamond, serif' }}
                    >
                      {polishDisplayText(eliteCardCaption) || 'Pırlanta özet burada görünür.'}
                    </p>
                    <div className="mt-3 h-[3px] w-12 rounded-sm bg-[#e02e2e]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void downloadVisualForSelected()}
                  className="mt-3 w-full border border-[rgba(212,175,55,0.35)] bg-black py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#d7bf7a] hover:border-[rgba(212,175,55,0.55)]"
                >
                  İndir (.jpg/.mp4)
                </button>
              </div>
              <div className="space-y-4 border border-[rgba(255,255,255,0.12)] bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.07),rgba(0,0,0,1)_55%)] p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_20px_48px_rgba(0,0,0,0.55)]">
                {previewVideoUrl ? (
                  <div className="overflow-hidden rounded-md border border-[rgba(255,255,255,0.14)] bg-black">
                    <video
                      src={previewVideoUrl}
                      className="h-48 w-full object-cover"
                      muted
                      autoPlay
                      loop
                      playsInline
                      preload="metadata"
                    />
                  </div>
                ) : imageUrl ? (
                  <div className="overflow-hidden rounded-md border border-[rgba(255,255,255,0.14)] bg-black">
                    <img
                      src={imageUrl}
                      alt={title || 'Nabız haber görseli'}
                      className="h-48 w-full object-cover"
                      style={{ objectFit: 'cover', objectPosition: 'center center' }}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : null}
                <h2 className="font-serif text-4xl font-semibold leading-tight tracking-tight text-[#f2efe8] md:text-5xl">
                  {polishDisplayText(title) || '—'}
                </h2>
                {summary ? (
                  <p className="font-serif text-xl italic leading-relaxed text-[#c8bfaf]">
                    {polishDisplayText(summary)}
                  </p>
                ) : null}
                <div className="font-serif whitespace-pre-wrap text-[1.2rem] leading-relaxed text-[#d8d0c4]">
                  {polishDisplayText(body) || 'AI Düzenle ile Nabız metnini üretin.'}
                </div>
              </div>
              <button
                type="button"
                disabled={busyPub}
                onClick={() => void handlePublish()}
                className="w-full border border-[rgba(255,255,255,0.22)] bg-black py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#d0d0d0] hover:bg-[#0a0a0a] disabled:opacity-40"
              >
                {busyPub ? '…' : 'Yayınla'}
              </button>
              {drafts.find((x) => x.id === selectedId)?.status === 'awaiting_edit' ? (
                <p className="font-sans text-[11px] text-[#826d6d]">
                  AI tam Nabız gövdesi üretmedi; ham/tel metin veya aşağıdaki gövde alanından en az ~24
                  karakter ile Yayınla kullanılabilir.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border border-[rgba(255,255,255,0.12)] bg-black p-4 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
              Başlık <span className="text-[#3d3d3d]">(EB Garamond)</span>
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-editorial text-lg text-[#dedede] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
              Sosyal manşet <span className="text-[#3d3d3d]">(şerit / elite kart)</span>
            </label>
            <input
              value={socialHeadline}
              onChange={(e) => setSocialHeadline(e.target.value)}
              className="mt-1 w-full border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-editorial text-base text-[#d4c4a8] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
              AI Özet <span className="text-[#3d3d3d]">(App · 1-2 cümle · EB Garamond)</span>
            </label>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="mt-1 w-full border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-editorial text-sm text-[#a8a8a8] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
              Gövde <span className="text-[#3d3d3d]">(EB Garamond)</span>
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              className="mt-1 w-full resize-none border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-editorial text-[1.2rem] leading-relaxed text-[#b0b0b0] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
          </div>
        </div>

        {msg ? (
          <p className="mt-4 border border-[rgba(255,255,255,0.12)] bg-black px-4 py-3 font-mono text-[11px] text-[#8a8a8a]">
            {msg}
          </p>
        ) : null}
      </section>
    </div>
  );
}
