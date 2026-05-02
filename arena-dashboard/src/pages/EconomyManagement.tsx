import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { NewsRow, StockGameRow } from '../lib/types';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime';
import { useSession } from '../context/SessionContext';
import { triggerVerticalScraper } from '../lib/panelVerticalScraper';

export default function EconomyManagement() {
  const { accessToken } = useSession();
  const [games, setGames] = useState<StockGameRow[]>([]);
  const [news, setNews] = useState<NewsRow[]>([]);
  const [msg, setMsg] = useState('');
  const [vertBusy, setVertBusy] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [refPrice, setRefPrice] = useState('');
  const [gameDate, setGameDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [closesAt, setClosesAt] = useState('');
  const [closePrice, setClosePrice] = useState('');
  const [result, setResult] = useState<'up' | 'down' | ''>('');

  const load = useCallback(async () => {
    const [g, n] = await Promise.all([
      supabase.from('stock_games').select('*').order('date', { ascending: false }).limit(40),
      supabase
        .from('news')
        .select('id, title, published_at')
        .eq('category', 'ekonomi')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(20),
    ]);
    if (g.error) setMsg(g.error.message);
    else setGames((g.data ?? []) as StockGameRow[]);
    if (!n.error) setNews((n.data ?? []) as NewsRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useSupabaseRealtime('stock_games', () => {
    void load();
  });

  const upsertGame = async () => {
    setMsg('');
    const ref = parseFloat(refPrice.replace(',', '.'));
    if (!symbol.trim() || !displayName.trim() || Number.isNaN(ref)) {
      setMsg('Sembol, ad ve referans fiyat zorunlu.');
      return;
    }
    const row: Record<string, unknown> = {
      symbol: symbol.trim().toUpperCase(),
      display_name: displayName.trim(),
      ref_price: ref,
      date: gameDate,
    };
    if (closesAt) row.closes_at = new Date(closesAt).toISOString();
    if (closePrice !== '') {
      const c = parseFloat(closePrice.replace(',', '.'));
      if (!Number.isNaN(c)) row.close_price = c;
    }
    if (result === 'up' || result === 'down') row.result = result;

    const { error } = await supabase.from('stock_games').upsert(row, { onConflict: 'symbol,date' });
    if (error) setMsg(error.message);
    else {
      setMsg('Borsa oyunu kaydedildi. Realtime ile mobil tarafa düşer.');
      void load();
    }
  };

  return (
    <div className="min-h-full bg-black px-6 py-6">
      <header className="border-b border-[rgba(255,255,255,0.14)] pb-4">
        <h1 className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#8f8f8f]">Ekonomi Yönetimi</h1>
        <p className="mt-2 max-w-xl font-editorial text-sm leading-relaxed text-[#5c5c5c]">
          Günlük tahmin oyunları ve ekonomi haber akışı. Tablo güncellemeleri anında çoğaltılır.
        </p>
        <button
          type="button"
          disabled={vertBusy || !accessToken}
          onClick={() => void runEkonomiPipeline()}
          className="mt-4 border border-[rgba(212,175,55,0.4)] bg-black px-4 py-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#d7bf7a] disabled:opacity-40"
        >
          {vertBusy ? '…' : 'Ekonomi haber borusu (RSS → taslak → AI)'}
        </button>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <section className="border border-[rgba(255,255,255,0.14)] bg-black p-5">
          <h2 className="border-b border-[rgba(255,255,255,0.1)] pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
            Oyun satırı
          </h2>
          <div className="mt-4 grid gap-3">
            <input
              placeholder="Sembol (ör. USDTRY)"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#a0a0a0] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
            <input
              placeholder="Görünen ad"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#a0a0a0] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
            <input
              placeholder="Referans fiyat"
              value={refPrice}
              onChange={(e) => setRefPrice(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#a0a0a0] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
            <input
              type="date"
              value={gameDate}
              onChange={(e) => setGameDate(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#707070] outline-none"
            />
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#707070] outline-none"
            />
            <input
              placeholder="Kapanış fiyat (opsiyonel)"
              value={closePrice}
              onChange={(e) => setClosePrice(e.target.value)}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] text-[#a0a0a0] outline-none focus:border-[rgba(255,255,255,0.28)]"
            />
            <select
              value={result}
              onChange={(e) => setResult(e.target.value as 'up' | 'down' | '')}
              className="border border-[rgba(255,255,255,0.12)] bg-black px-3 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#808080] outline-none"
            >
              <option value="">Sonuç (seç)</option>
              <option value="up">up</option>
              <option value="down">down</option>
            </select>
            <button
              type="button"
              onClick={() => void upsertGame()}
              className="border border-[rgba(255,255,255,0.22)] bg-black py-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#c0c0c0] hover:bg-[#0a0a0a]"
            >
              Kaydet / Güncelle
            </button>
          </div>
        </section>

        <section>
          <h2 className="border-b border-[rgba(255,255,255,0.14)] pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
            Kayıtlı oyunlar
          </h2>
          <div className="mt-0 max-h-[320px] overflow-auto border border-[rgba(255,255,255,0.14)]">
            <table className="w-full border-collapse font-mono text-[10px]">
              <thead className="sticky top-0 bg-black">
                <tr className="border-b border-[rgba(255,255,255,0.14)] text-[#4a4a4a]">
                  <th className="p-2 text-left font-normal uppercase">Sembol</th>
                  <th className="p-2 text-left font-normal uppercase">Tarih</th>
                  <th className="p-2 text-right font-normal uppercase">Ref</th>
                  <th className="p-2 text-right font-normal uppercase">Kapanış</th>
                </tr>
              </thead>
              <tbody>
                {games.map((g) => (
                  <tr key={g.id} className="border-b border-[rgba(255,255,255,0.06)] text-[#7a7a7a]">
                    <td className="p-2 text-[#9a9a9a]">{g.symbol}</td>
                    <td className="p-2">{g.date}</td>
                    <td className="p-2 text-right">{g.ref_price}</td>
                    <td className="p-2 text-right">{g.close_price ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 border-b border-[rgba(255,255,255,0.14)] pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
            Ekonomi haberleri
          </h2>
          <ul className="mt-0 divide-y divide-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.14)]">
            {news.map((n) => (
              <li key={n.id} className="px-4 py-3">
                <p className="font-editorial text-base text-[#c8c8c8]">{n.title}</p>
                <p className="mt-1 font-mono text-[9px] text-[#454545]">{n.published_at}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {msg ? (
        <p className="mt-6 border border-[rgba(255,255,255,0.12)] px-4 py-3 font-mono text-[11px] text-[#7a7a7a]">{msg}</p>
      ) : null}
    </div>
  );
}
