import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../context/SessionContext';
import {
  buildInsightCaption,
  cleanInsightDisplayText,
  fullSourceLabelForStrip,
  sanitizeCardHeadline,
} from '../lib/socialEliteCardText';
import { paintEliteOverlay, paintEliteSocialCard } from '../lib/eliteSocialCardCanvas';

const TARGETS = ['X', 'Instagram', 'TikTok', 'YouTube Shorts'] as const;
const VIDEO_MIME_CANDIDATES = ['video/mp4;codecs=h264', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

function pickSupportedVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const mime of VIDEO_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return null;
}

export default function UnifiedEditorPage() {
  const { accessToken } = useSession();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [diamondText, setDiamondText] = useState('');
  /** Elite kart şerit/manşet alanı (sosyal çıktı) */
  const [stripeHeadline, setStripeHeadline] = useState('');
  const [location, setLocation] = useState('TÜRKİYE');
  const [source, setSource] = useState('NABIZ');
  const [target, setTarget] = useState<(typeof TARGETS)[number]>('X');
  const [imgUrl, setImgUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const logoDataUri =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABmJLR0QA/wD/AP+gvaeTAAAB+0lEQVR4nO2aMU7DMBBF30Qh5A6UkJDiBMoJcQJ0AiVxAqWkgIXiBDgBdKQ4gXICJ7ABOwFNR2k9jR0n7eQ2nUj7k+y7f5fJb8xQ3wV5q6WqAABQf5Kk6VYv6p5i7rQfS9L0x4TQ4f4VfD6f8f6M4w2fQ9+3QWJm8gA5N0Qm3h8Yq8QmQkM2w5r2x3oS8f3iKJ1z9w2R7YfGk0b6m4h3n4e3VtWz5FQ4TQ3yA3rN0zPj1v0vJ4o3L3g6gJf8V8Rr0k8qj8wM8Qx8q3Y0k8nQ9d1vQ0r9nPp4xvWm0m0yZJp9M8b9fD2j9sG7YI5Zl6vV7f8Yz5wLwQx8f3g2kQKJxO3x7Yk4m4z2QqFQ3d3d2m+Xy+WmL8k8m0z8m4S0m4A8r5fL5fH4n8qz8fD3i7fYx0j8j8fD0D0B5Jk6nQ6fQ3d3d0v8gV6vV6vY8wz6fD4fB4P4j+q3w8x8fH0fQfQFVVVfW3b9+ePn36dPny5cvHjx8/fvy4fPny5cvHjx8/fvy4fPny5cvHjz8A7W8e8mF0A2sAAAAASUVORK5CYII=';

  const summaryText = useMemo(() => {
    const raw = (diamondText || text).trim();
    const built = buildInsightCaption({
      raw_input: raw,
      editorial_body: raw,
      editorial_content: raw,
      editorial_title: title,
    });
    return cleanInsightDisplayText(built);
  }, [diamondText, text, title]);
  const normalizedSource = useMemo(() => fullSourceLabelForStrip(text, source, ''), [source, text]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cardTitle = sanitizeCardHeadline((stripeHeadline || title || 'Nabız Elite').trim());
    let cancelled = false;
    let raf = 0;

    const drawVideoPreview = async () => {
      const video = previewVideoRef.current;
      if (!video || cancelled) return;
      const vw = Math.max(video.videoWidth, 1);
      const vh = Math.max(video.videoHeight, 1);
      const scale = Math.max(1080 / vw, 1350 / vh);
      const w = vw * scale;
      const h = vh * scale;
      ctx.drawImage(video, (1080 - w) / 2, (1350 - h) / 2, w, h);
      await paintEliteOverlay(ctx, {
        cardTitle,
        summaryText,
        source: normalizedSource,
        category: 'gundem',
        logoDataUri,
        locationLabel: location,
      });
      if (!cancelled) {
        raf = window.requestAnimationFrame(() => {
          void drawVideoPreview();
        });
      }
    };

    if (videoUrl) {
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, 1080, 1350);
      raf = window.requestAnimationFrame(() => {
        void drawVideoPreview();
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(raf);
      };
    }

    if (imgUrl) {
      void paintEliteSocialCard(ctx, {
        cardTitle,
        summaryText,
        source: normalizedSource,
        category: 'gundem',
        bgUrl: imgUrl,
        logoDataUri,
        locationLabel: location,
      });
    } else {
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, 1080, 1350);
      void paintEliteOverlay(ctx, {
        cardTitle,
        summaryText: summaryText || 'Pırlanta özet burada görünecek.',
        source: normalizedSource,
        category: 'gundem',
        logoDataUri,
        locationLabel: location,
      });
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [imgUrl, videoUrl, title, stripeHeadline, summaryText, normalizedSource, location, logoDataUri]);

  const onImagePick = (file: File | null) => {
    if (!file) return;
    setVideoUrl('');
    setImgUrl(URL.createObjectURL(file));
  };

  const onVideoPick = (file: File | null) => {
    if (!file) return;
    setImgUrl('');
    setVideoUrl(URL.createObjectURL(file));
  };

  const runEliteAi = async () => {
    if (!accessToken) {
      setMsg('Oturum gerekli (giriş yapın).');
      return;
    }
    const raw = `${title ? `[BAŞLIK] ${title}\n\n` : ''}${text}`.trim();
    if (raw.length < 24) {
      setMsg('AI için en az birkaç cümle metin veya başlık girin.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/ai-editorial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ rawText: raw }),
      });
      const body = await res.text();
      const j = body
        ? (JSON.parse(body) as {
            title?: string;
            appSummary?: string;
            summary?: string;
            socialHeadline?: string;
            body?: string;
            imageUrl?: string;
            error?: string;
          })
        : {};
      if (!res.ok) {
        setMsg(j.error ?? `AI hata (${res.status})`);
        return;
      }
      const t = (j.title ?? '').trim();
      const app = (j.appSummary ?? j.summary ?? j.body ?? '').trim();
      const soc = (j.socialHeadline ?? '').trim() || t;
      if (t) setTitle(t);
      if (app) setDiamondText(app);
      setStripeHeadline(soc);
      if (typeof j.imageUrl === 'string' && j.imageUrl.startsWith('http')) setImgUrl(j.imageUrl);
      setMsg('Elite AI: App özeti + sosyal manşet uygulandı.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'AI ağ hatası');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setBusy(true);
    setMsg('');
    try {
      const cardTitle = sanitizeCardHeadline((stripeHeadline || title || 'Nabız Elite').trim());
      if (videoUrl) {
        const mime = pickSupportedVideoMime();
        if (!mime) throw new Error('Tarayıcı video encode desteği yok.');
        const video = document.createElement('video');
        video.src = videoUrl;
        video.muted = true;
        video.playsInline = true;
        await new Promise<void>((resolve, reject) => {
          video.onloadedmetadata = () => resolve();
          video.onerror = () => reject(new Error('Video yüklenemedi.'));
        });
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas oluşturulamadı.');
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_500_000 });
        const chunks: Blob[] = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size) chunks.push(ev.data);
        };
        const done = new Promise<Blob>((resolve) => {
          rec.onstop = () => resolve(new Blob(chunks, { type: mime }));
        });
        await video.play();
        rec.start(100);
        const maxDur = Math.min(18, Math.max(6, Number.isFinite(video.duration) ? video.duration : 10));
        const start = performance.now();
        await new Promise<void>((resolve) => {
          const draw = async () => {
            const elapsed = (performance.now() - start) / 1000;
            const finished = elapsed >= maxDur || video.ended || video.paused;
            const scale = Math.max(1080 / Math.max(video.videoWidth, 1), 1350 / Math.max(video.videoHeight, 1));
            const w = video.videoWidth * scale;
            const h = video.videoHeight * scale;
            ctx.drawImage(video, (1080 - w) / 2, (1350 - h) / 2, w, h);
            await paintEliteOverlay(ctx, {
              cardTitle,
              summaryText,
              source: normalizedSource,
              category: 'gundem',
              logoDataUri,
              locationLabel: location,
            });
            if (finished) resolve();
            else requestAnimationFrame(() => void draw());
          };
          void draw();
        });
        video.pause();
        rec.stop();
        const blob = await done;
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NABIZ_ELITE_MANUEL_${target.toLowerCase().replace(/\s+/g, '_')}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setMsg(`Video üretildi (${target})`);
        return;
      }

      if (!imgUrl) throw new Error('Görsel veya video yükleyin.');
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas oluşturulamadı.');
      await paintEliteSocialCard(ctx, {
        cardTitle,
        summaryText,
        source: normalizedSource,
        category: 'gundem',
        bgUrl: imgUrl,
        logoDataUri,
        locationLabel: location,
      });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('JPG oluşturulamadı.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NABIZ_ELITE_MANUEL_${target.toLowerCase().replace(/\s+/g, '_')}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg(`Görsel üretildi (${target})`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Üretim hatası');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full bg-black p-5 text-[#e8e8e8]">
      <h1 className="font-mono text-[12px] uppercase tracking-[0.22em] text-[#d8d8d8]">MANUEL SOSYAL MEDYA ÜRET</h1>
      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#6e6e6e]">
        Otonom scraper akışından bağımsız manuel içerik fabrikası
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-3 border border-white/15 bg-[#050505] p-4">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Başlık" className="w-full border border-white/15 bg-black px-3 py-2 text-sm" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Haber metni (AI buradan pırlanta özeti çıkarır)" rows={6} className="w-full border border-white/15 bg-black px-3 py-2 text-sm" />
          <textarea value={diamondText} onChange={(e) => setDiamondText(e.target.value)} placeholder="Pırlanta Metin (opsiyonel, 2 cümle elit ana fikir)" rows={4} className="w-full border border-[rgba(212,175,55,0.35)] bg-black px-3 py-2 text-sm text-[#f0e7d0]" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="border border-white/15 p-2 text-xs">Görsel Yükle <input type="file" accept="image/*" onChange={(e) => onImagePick(e.target.files?.[0] ?? null)} className="mt-1 block w-full" /></label>
            <label className="border border-white/15 p-2 text-xs">Video Yükle <input type="file" accept="video/*" onChange={(e) => onVideoPick(e.target.files?.[0] ?? null)} className="mt-1 block w-full" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Konum Sor" className="border border-white/15 bg-black px-3 py-2 text-sm" />
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Kaynak Sor" className="border border-white/15 bg-black px-3 py-2 text-sm" />
          </div>
          <select value={target} onChange={(e) => setTarget(e.target.value as (typeof TARGETS)[number])} className="w-full border border-white/15 bg-black px-3 py-2 text-sm">
            {TARGETS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !accessToken}
              onClick={() => void runEliteAi()}
              className="flex-1 border border-white/20 bg-[#0a0a0a] py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#c4c4c4] disabled:opacity-50"
            >
              Elite AI (App + Sosyal)
            </button>
            <button type="button" disabled={busy} onClick={() => void download()} className="flex-[2] border border-[rgba(212,175,55,0.45)] py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#d7bf7a] disabled:opacity-50">
              {busy ? 'Üretiliyor...' : '1080×1350 İNDİR (.jpg)'}
            </button>
          </div>
          <p className="text-[11px] text-[#8d8d8d]">Pırlanta özet otomatik olarak teknik/saat kodlarından arındırılır ve 2 cümle ana fikir formatında mühürlenir.</p>
          {msg ? <p className="text-xs text-[#9ec8ff]">{msg}</p> : null}
        </div>
        <div className="overflow-hidden border border-white/15 bg-[#030303]">
          {videoUrl ? <video ref={previewVideoRef} src={videoUrl} className="hidden" muted autoPlay loop playsInline /> : null}
          <canvas ref={previewCanvasRef} width={1080} height={1350} className="aspect-[4/5] w-full object-cover" />
        </div>
      </div>
    </div>
  );
}

