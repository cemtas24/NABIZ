import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime';
import type { NewsRow } from '../lib/types';

export default function PublishedNewsPage() {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<NewsRow[]>([]);
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyBulk, setBusyBulk] = useState(false);

  const load = useCallback(async () => {
    setMsg('');
    const { data, error } = await supabase
      .from('news')
      .select('*')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(200);
    if (error) {
      setMsg(error.message);
      setItems([]);
      return;
    }
    const rows = (data ?? []) as NewsRow[];
    setItems(rows);
    setSelectedIds((prev) => prev.filter((id) => rows.some((r) => r.id === id)));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => {
      void load();
    }, 15000);
    return () => clearInterval(id);
  }, [load]);

  useSupabaseRealtime('news', () => {
    void load();
  });

  const removeFromApp = async (id: string) => {
    setBusyId(id);
    setMsg('');
    try {
      const { error: delErr } = await supabase.from('news').delete().eq('id', id);
      if (delErr) {
        setMsg(delErr.message);
        return;
      }
      await supabase
        .from('news_drafts')
        .update({ status: 'draft', published_news_id: null })
        .eq('published_news_id', id);
      setMsg('Haber yayından kaldırıldı; ilgili taslaklar bağlantıdan ayırıldı.');
      void load();
    } finally {
      setBusyId(null);
    }
  };

  const removeManyFromApp = async (ids: string[]) => {
    if (!ids.length) return;
    setBusyBulk(true);
    setMsg('');
    try {
      const { error: delErr } = await supabase.from('news').delete().in('id', ids);
      if (delErr) {
        setMsg(delErr.message);
        return;
      }
      await supabase
        .from('news_drafts')
        .update({ status: 'draft', published_news_id: null })
        .in('published_news_id', ids);
      setSelectedIds([]);
      setMsg(`${ids.length} haber yayından kaldırıldı.`);
      void load();
    } finally {
      setBusyBulk(false);
    }
  };

  const nukeAll = async () => {
    if (!items.length) return;
    setBusyBulk(true);
    setMsg('');
    try {
      const allIds = items.map((i) => i.id);
      const { error: delErr } = await supabase.from('news').delete().in('id', allIds);
      if (delErr) {
        setMsg(delErr.message);
        return;
      }
      await supabase
        .from('news_drafts')
        .update({ status: 'draft', published_news_id: null })
        .not('published_news_id', 'is', null);
      setSelectedIds([]);
      setMsg('Tüm yayın tablosu temizlendi.');
      void load();
    } finally {
      setBusyBulk(false);
    }
  };

  const allChecked = items.length > 0 && selectedIds.length === items.length;
  const toggleSelectAll = () => {
    if (allChecked) setSelectedIds([]);
    else setSelectedIds(items.map((i) => i.id));
  };

  const toggleBreaking = async (id: string, current: boolean) => {
    setBusyId(id);
    setMsg('');
    try {
      const { error } = await supabase.from('news').update({ is_breaking: !current }).eq('id', id);
      if (error) {
        setMsg(error.message);
        return;
      }
      setMsg(!current ? 'Son dakika işaretlendi.' : 'Son dakika kaldırıldı.');
      void load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-full border-b border-[rgba(255,255,255,0.14)] bg-black px-5 py-6 lg:px-10">
      <header className="border-b border-[rgba(255,255,255,0.14)] pb-5">
        <h1 className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#9a9a9a]">Yayındaki Haberler</h1>
        <p className="mt-2 max-w-2xl font-editorial text-sm leading-relaxed text-[#5c5c5c]">
          Uygulamada şu an görünen <code className="text-[#7a7a7a]">public.news</code> kayıtları. Kaldırma ve son dakika
          buradan yönetilir; taslak tablosu ile senkron tutulur.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyBulk || items.length === 0}
            onClick={toggleSelectAll}
            className="border border-[rgba(255,255,255,0.2)] bg-[#0a0a0a] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-[#a8a8a8] hover:border-[rgba(255,255,255,0.4)] disabled:opacity-40"
          >
            {allChecked ? 'Seçimi Kaldır' : 'TÜMÜNÜ SEÇ'}
          </button>
          <button
            type="button"
            disabled={busyBulk || selectedIds.length === 0}
            onClick={() => {
              if (!window.confirm(`${selectedIds.length} haberi yayından kaldırmak istiyor musunuz?`)) return;
              void removeManyFromApp(selectedIds);
            }}
            className="border border-[rgba(200,80,80,0.45)] bg-[rgba(40,12,12,0.35)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-[#d08080] hover:border-[rgba(255,120,120,0.6)] disabled:opacity-40"
          >
            SEÇİLENLERİ SİL
          </button>
          <button
            type="button"
            disabled={busyBulk || items.length === 0}
            onClick={() => {
              if (!window.confirm('TÜM yayın tablosu silinecek. Emin misiniz?')) return;
              void nukeAll();
            }}
            className="border border-[rgba(255,60,60,0.6)] bg-[rgba(60,0,0,0.45)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-[#ff9b9b] hover:border-[rgba(255,120,120,0.8)] disabled:opacity-40"
          >
            TÜMÜNÜ SİL
          </button>
        </div>
      </header>
      {msg ? (
        <p className="mt-4 font-mono text-[10px] leading-relaxed text-[#7a9ab8]">{msg}</p>
      ) : null}
      <ul className="mt-6 divide-y divide-[rgba(255,255,255,0.08)]">
        {items.length === 0 ? (
          <li className="py-10 font-sans text-sm text-[#5c5c5c]">Yayında haber yok veya liste yüklenemedi.</li>
        ) : (
          items.map((n) => (
            <li
              key={n.id}
              id={`published-row-${n.id}`}
              className="flex flex-col gap-3 py-5 lg:flex-row lg:items-start lg:justify-between"
            >
              <div className="min-w-0 flex-1">
                <label className="mb-2 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-[#6a6a6a]">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(n.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds((prev) => [...new Set([...prev, n.id])]);
                      else setSelectedIds((prev) => prev.filter((id) => id !== n.id));
                    }}
                  />
                  Seç
                </label>
                <p className="font-editorial text-[17px] leading-snug text-[#d6d0c8]">{n.title}</p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#4a4a4a]">
                  {n.category ?? '—'} · {n.published_at ? new Date(n.published_at).toLocaleString('tr-TR') : '—'}
                  {n.is_breaking ? (
                    <span className="ml-2 text-[#c45a5a]">· SON DAKİKA</span>
                  ) : null}
                </p>
                {n.source_url ? (
                  <p className="mt-1 truncate font-mono text-[9px] text-[#555]">{n.source_url}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === n.id}
                  onClick={() => void toggleBreaking(n.id, Boolean(n.is_breaking))}
                  className="border border-[rgba(255,255,255,0.2)] bg-[#0a0a0a] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-[#a8a8a8] hover:border-[rgba(255,200,120,0.45)] hover:text-[#e8c090] disabled:opacity-40"
                >
                  {n.is_breaking ? 'Son dakika yapma' : 'Son dakika yap'}
                </button>
                <button
                  type="button"
                  disabled={busyId === n.id}
                  onClick={() => {
                    if (!window.confirm('Bu haberi uygulamadan tamamen kaldırmak istediğinize emin misiniz?')) return;
                    void removeFromApp(n.id);
                  }}
                  className="border border-[rgba(200,80,80,0.45)] bg-[rgba(40,12,12,0.35)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-[#d08080] hover:border-[rgba(255,120,120,0.6)] disabled:opacity-40"
                >
                  Kaldır
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
