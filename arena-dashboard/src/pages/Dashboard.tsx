import { NavLink, Outlet } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { ensureFreshPanelSession } from '../lib/panelAuthRefresh';

const navItems = [
  { to: '/taslaklar', label: 'Haber Taslakları' },
  { to: '/yayindaki-haberler', label: 'YAYINDAKİ HABERLER' },
  { to: '/sorular', label: 'SORULAR' },
  { to: '/manuel-sosyal-medya', label: 'MANUEL SOSYAL MEDYA ÜRET' },
  { to: '/spor', label: 'Spor Kontrol' },
  { to: '/ekonomi', label: 'Ekonomi Yönetimi' },
] as const;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'block border-b border-[rgba(255,255,255,0.14)] px-5 py-4 font-mono text-[11px] uppercase tracking-[0.22em] no-underline transition-colors',
    isActive ? 'bg-[#0a0a0a] text-[#ececec]' : 'text-[#7a7a7a] hover:bg-[#080808] hover:text-[#c4c4c4]',
  ].join(' ');

export default function Dashboard() {
  const { signOut, user, accessToken } = useSession();
  const [systemBusy, setSystemBusy] = useState(false);
  const [systemMsg, setSystemMsg] = useState('');

  const triggerSystemUpdate = useCallback(async (opts?: { silent?: boolean; fireCleanup?: boolean }) => {
    if (!accessToken) {
      setSystemMsg('Oturum anahtarı bulunamadı.');
      return;
    }
    const silent = Boolean(opts?.silent);
    const fireCleanup = opts?.fireCleanup ?? false;
    setSystemBusy(true);
    if (!silent) setSystemMsg('');
    try {
      const fresh = await ensureFreshPanelSession({ force: true });
      if (!fresh?.accessToken) throw new Error('Oturum yenilenemedi; lütfen tekrar giriş yapın.');
      const res = await fetch('/api/trigger-scraper', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${fresh.accessToken}`,
        },
        body: JSON.stringify({ limit: 96 }),
      });
      const text = await res.text();
      let parsed: { ok?: boolean; error?: string; output?: string } = {};
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        throw new Error('Sunucu geçersiz yanıt döndü.');
      }
      if (!res.ok) {
        throw new Error(parsed.error ?? `Sistem güncelleme başarısız (${res.status})`);
      }
      const socialFresh = (await ensureFreshPanelSession({ force: true })) ?? fresh;
      await fetch('/api/generate-social-content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${socialFresh.accessToken}`,
        },
        body: JSON.stringify({ limit: 96 }),
      }).catch(() => {});
      if (fireCleanup) {
        const cleanFresh = (await ensureFreshPanelSession({ force: true })) ?? socialFresh;
        await fetch('/api/cleanup-news-drafts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            Authorization: `Bearer ${cleanFresh.accessToken}`,
          },
          body: JSON.stringify({ mode: 'hours', keepHours: 24 }),
        });
      }
      if (!silent) {
        const tail = (parsed.output ?? '').trim();
        setSystemMsg(
          tail
            ? `Sistem ateşlendi ve scraper tamamlandı:\n${tail.slice(0, 700)}`
            : 'Sistem ateşlendi: scraper ve otomatik bakım servisi çalışıyor.',
        );
      }
    } catch (e) {
      if (!silent) setSystemMsg(e instanceof Error ? e.message : 'Ağ hatası');
    } finally {
      setSystemBusy(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    void triggerSystemUpdate({ silent: true });
    // Otonom tel: 15–30 dk bandında stabil orta değer (20 dk); Vercel cron ayrıca her 15 dk tetikler.
    const timer = window.setInterval(() => {
      void triggerSystemUpdate({ silent: true });
    }, 20 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [accessToken, triggerSystemUpdate]);

  useEffect(() => {
    if (!accessToken) return;
    let timeoutId: number | null = null;
    let intervalId: number | null = null;

    const runMidnightPurge = async () => {
      await fetch('/api/cleanup-news-drafts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ mode: 'hours', keepHours: 24 }),
      }).catch(() => {});
    };

    const schedule = () => {
      const now = new Date();
      const next = new Date(now);
      next.setDate(now.getDate() + 1);
      next.setHours(0, 0, 0, 0);
      const wait = Math.max(next.getTime() - now.getTime(), 5_000);
      timeoutId = window.setTimeout(() => {
        void runMidnightPurge();
        intervalId = window.setInterval(() => {
          void runMidnightPurge();
        }, 24 * 60 * 60 * 1000);
      }, wait);
    };

    schedule();
    return () => {
      if (timeoutId != null) window.clearTimeout(timeoutId);
      if (intervalId != null) window.clearInterval(intervalId);
    };
  }, [accessToken]);

  return (
    <div className="flex min-h-screen bg-black text-[#e8e8e8]">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-[rgba(255,255,255,0.22)] bg-black">
        <div className="border-b border-[rgba(255,255,255,0.22)] px-5 py-6">
          <img src="/branding/image_f27d1e.png" alt="Nabız Elite" className="h-10 w-auto object-contain" />
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#b0b0b0]">Yonetim</p>
        </div>
        <nav className="flex-1">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass} end={item.to === '/taslaklar'}>
              {item.label}
            </NavLink>
          ))}
          <div className="px-4 py-4">
            <button
              type="button"
              disabled={systemBusy}
              onClick={() => void triggerSystemUpdate({ fireCleanup: true })}
              className="w-full border border-[rgba(126,184,255,0.4)] bg-[rgba(18,28,40,0.55)] py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#9ec8ff] hover:border-[rgba(126,184,255,0.65)] hover:text-[#d6e8ff] disabled:opacity-50"
            >
              {systemBusy ? 'Sistem Çalışıyor...' : 'SİSTEMİ ATEŞLE'}
            </button>
            {systemMsg ? (
              <p className="mt-2 font-mono text-[9px] leading-relaxed text-[#6f8fb0]">{systemMsg}</p>
            ) : null}
          </div>
        </nav>
        <div className="border-t border-[rgba(255,255,255,0.22)] p-4">
          <p className="truncate font-mono text-[10px] text-[#5c5c5c]">{user?.email ?? '—'}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-3 w-full border border-[rgba(255,255,255,0.22)] bg-transparent py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#9a9a9a] hover:border-[rgba(255,255,255,0.35)] hover:text-[#d0d0d0]"
          >
            Çıkış
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto bg-black">
        <Outlet />
      </main>
    </div>
  );
}
