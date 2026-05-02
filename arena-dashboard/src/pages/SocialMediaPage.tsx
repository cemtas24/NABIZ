import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../context/SessionContext';
import { ensureFreshPanelSession } from '../lib/panelAuthRefresh';

type SocialRow = {
  id: string;
  news_id: string | null;
  image_url: string | null;
  video_url?: string | null;
  caption: string | null;
  created_at: string;
  news?: { id?: string; title?: string | null } | null;
};

function fmtIso(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'medium' });
}

const DRAFT_GEN_DEBOUNCE_MS = 2200;

export default function SocialMediaPage() {
  const { accessToken } = useSession();
  const [rows, setRows] = useState<SocialRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const genLockRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setMsg('');
    const { data, error } = await supabase
      .from('social_media_contents')
      .select('id, news_id, image_url, video_url, caption, created_at, news:news_id(id,title)')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(500);
    setBusy(false);
    if (error) {
      const code = (error as { code?: string }).code;
      const msgLower = String(error.message ?? '').toLowerCase();
      const schemaMissing =
        code === '42P01' ||
        code === 'PGRST204' ||
        msgLower.includes('schema cache') ||
        msgLower.includes('social_media_contents');
      setMsg(schemaMissing ? '' : error.message);
      setRows([]);
      return;
    }
    setRows((data ?? []) as SocialRow[]);
  }, []);

  const runGenerate = useCallback(async () => {
    if (genLockRef.current) return;
    genLockRef.current = true;
    setGenBusy(true);
    try {
      const fresh = await ensureFreshPanelSession({ force: false });
      if (!fresh?.accessToken) {
        setMsg('Oturum bulunamadı veya süresi doldu; yeniden giriş yapın.');
        return;
      }
      const res = await fetch('/api/generate-social-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${fresh.accessToken}`,
        },
        body: JSON.stringify({ limit: 96 }),
      });
      const txt = await res.text();
      const j = txt ? (JSON.parse(txt) as { ok?: boolean; generated?: number; error?: string }) : {};
      if (!res.ok) {
        setMsg(j.error ?? `Üretim başarısız (${res.status}).`);
      } else {
        setMsg(`Sosyal içerik üretildi: ${j.generated ?? 0}`);
      }
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Üretim hatası');
    } finally {
      genLockRef.current = false;
      setGenBusy(false);
    }
  }, [load]);

  const scheduleGenerateFromDrafts = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void runGenerate();
    }, DRAFT_GEN_DEBOUNCE_MS);
  }, [runGenerate]);

  const downloadDirect = useCallback(async (row: SocialRow) => {
    const mediaUrl = (row.video_url ?? '').trim() || (row.image_url ?? '').trim();
    if (!mediaUrl) return;
    const ext = row.video_url ? 'mp4' : 'jpg';
    const fileName = `NABIZ_ELITE_ICERIK_${row.id}.${ext}`;
    try {
      if (row.video_url) {
        const res = await fetch(mediaUrl);
        if (!res.ok) throw new Error('Video indirilemedi.');
        const blob = await res.blob();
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
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      const loaded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gorsel indirilemedi.'));
      });
      img.src = mediaUrl;
      await loaded;
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas olusturulamadi.');
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      const x = (canvas.width - w) / 2;
      const y = (canvas.height - h) / 2;
      ctx.drawImage(img, x, y, w, h);
      const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('JPG olusturulamadi.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = mediaUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel(`social-media-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'social_media_contents' }, () => {
        void load();
      })
      .subscribe();
    const draftTrigger = supabase
      .channel(`social-media-autogen-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'news_drafts' }, () => {
        scheduleGenerateFromDrafts();
      })
      .subscribe();
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      void supabase.removeChannel(channel);
      void supabase.removeChannel(draftTrigger);
    };
  }, [load, scheduleGenerateFromDrafts]);

  useEffect(() => {
    if (!busy && rows.length === 0 && accessToken && !genBusy) {
      void runGenerate();
    }
  }, [busy, rows.length, accessToken, genBusy, runGenerate]);

  return (
    <div className="min-h-full border-b border-[rgba(255,255,255,0.14)] bg-black p-5 text-[#e8e8e8]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="font-mono text-[12px] uppercase tracking-[0.22em] text-[#d8d8d8]">SOSYAL MEDYA İÇERİKLERİ</h1>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#6e6e6e]">
            X / Instagram / TikTok hazır içerik bankası
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="border border-[rgba(255,255,255,0.2)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#bdbdbd] hover:border-[rgba(255,255,255,0.35)]"
        >
          Yenile
        </button>
        <button
          type="button"
          onClick={() => void runGenerate()}
          disabled={!accessToken || genBusy}
          className="ml-2 border border-[rgba(212,175,55,0.35)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#d7bf7a] hover:border-[rgba(212,175,55,0.6)] disabled:opacity-45"
        >
          {genBusy ? 'Üretiliyor…' : 'Otomatik Üret'}
        </button>
      </div>

      {msg ? <p className="mb-3 font-mono text-[10px] text-[#f17f7f]">{msg}</p> : null}
      {busy ? <p className="font-mono text-[10px] text-[#7f7f7f]">Yükleniyor…</p> : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <article key={r.id} className="overflow-hidden border border-[rgba(212,175,55,0.25)] bg-[#060606]">
            <div className="aspect-[4/5] w-full bg-[#111]">
              {r.video_url ? (
                <video
                  src={r.video_url}
                  className="h-full w-full object-cover"
                  muted
                  autoPlay
                  loop
                  playsInline
                  preload="metadata"
                />
              ) : r.image_url ? (
                <img src={r.image_url} alt={'Sosyal medya görseli'} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#7a7a7a]">
                  Görsel yok
                </div>
              )}
            </div>
            <div className="space-y-2 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#9f9f9f]">{fmtIso(r.created_at)}</p>
              <h2 className="line-clamp-2 text-sm text-[#efefef]">
                {r.news?.title?.trim()
                  ? r.news.title
                  : r.news_id
                    ? `News: ${r.news_id.slice(0, 8)}…`
                    : 'Nabız Elite Sosyal İçerik'}
              </h2>
              <p className="line-clamp-3 text-xs text-[#cfcfcf]">{r.caption ?? 'Açıklama yok'}</p>
              <div className="flex gap-2 pt-1">
                {r.image_url || r.video_url ? (
                  <button
                    type="button"
                    onClick={() => void downloadDirect(r)}
                    className="border border-[rgba(255,255,255,0.25)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-[#d7d7d7] hover:border-[rgba(255,255,255,0.45)]"
                  >
                    İndir
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
