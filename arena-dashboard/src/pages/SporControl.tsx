import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { NewsRow } from '../lib/types';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime';
import { useSession } from '../context/SessionContext';
import { triggerVerticalScraper } from '../lib/panelVerticalScraper';

type Row = {
  id: string;
  user_id: string;
  social_credit: number;
  duel_participation: number;
  discussion_count: number;
  comment_count: number;
  users?: { username: string | null } | null;
};

export default function SporControl() {
  const { accessToken } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [news, setNews] = useState<NewsRow[]>([]);
  const [msg, setMsg] = useState('');
  const [vertBusy, setVertBusy] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const [lb, nw] = await Promise.all([
      supabase
        .from('leaderboard')
        .select('id, user_id, social_credit, duel_participation, discussion_count, comment_count, users(username)')
        .order('social_credit', { ascending: false })
        .limit(80),
      supabase
        .from('news')
        .select('id, title, summary, content, category, published_at')
        .eq('category', 'spor')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(25),
    ]);
    if (lb.error) setMsg(lb.error.message);
    else {
      setRows((lb.data ?? []) as Row[]);
      const m: Record<string, string> = {};
      for (const r of (lb.data ?? []) as Row[]) {
        m[r.id] = String(r.social_credit);
      }
      setEdits(m);
    }
    if (!nw.error) setNews((nw.data ?? []) as NewsRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useSupabaseRealtime('leaderboard', () => {
    void load();
  });

  const saveRow = async (id: string) => {
    const v = parseInt(edits[id] ?? '0', 10);
    if (Number.isNaN(v)) {
      setMsg('Geçersiz sayı');
      return;
    }
    setMsg('');
    const { error } = await supabase.from('leaderboard').update({ social_credit: v }).eq('id', id);
    if (error) setMsg(error.message);
    else setMsg('Lig puanı güncellendi. Realtime ile yayıldı.');
    void load();
  };

  return (
    <div className="min-h-full bg-black px-6 py-6">
      <header className="border-b border-[rgba(255,255,255,0.14)] pb-4">
        <h1 className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#8f8f8f]">Spor Kontrol</h1>
        <p className="mt-2 max-w-xl font-editorial text-sm leading-relaxed text-[#5c5c5c]">
          Lig tablosu metrikleri ve son spor haber akışı. Güncellemeler Supabase Realtime üzerinden mobil uygulamaya iletilir.
        </p>
        <button
          type="button"
          disabled={vertBusy || !accessToken}
          onClick={() => void runSporPipeline()}
          className="mt-4 border border-[rgba(212,175,55,0.4)] bg-black px-4 py-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#d7bf7a] disabled:opacity-40"
        >
          {vertBusy ? '…' : 'Spor haber borusu (RSS → taslak → AI)'}
        </button>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="border-b border-[rgba(255,255,255,0.14)] pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
            Lig — sosyal kredi
          </h2>
          <div className="mt-0 border border-[rgba(255,255,255,0.14)]">
            <table className="w-full border-collapse text-left font-mono text-[10px]">
              <thead>
                <tr className="border-b border-[rgba(255,255,255,0.14)] text-[#4a4a4a]">
                  <th className="p-3 font-normal uppercase tracking-[0.15em]">Kullanıcı</th>
                  <th className="p-3 font-normal uppercase tracking-[0.15em]">Kredi</th>
                  <th className="p-3 font-normal uppercase tracking-[0.15em]">Kaydet</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[rgba(255,255,255,0.08)] text-[#8a8a8a]">
                    <td className="p-3 text-[#6a6a6a]">{r.users?.username ?? r.user_id.slice(0, 8)}</td>
                    <td className="p-3">
                      <input
                        value={edits[r.id] ?? ''}
                        onChange={(e) => setEdits((m) => ({ ...m, [r.id]: e.target.value }))}
                        className="w-24 border border-[rgba(255,255,255,0.12)] bg-black px-2 py-1 text-[11px] text-[#c8c8c8] outline-none focus:border-[rgba(255,255,255,0.28)]"
                      />
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => void saveRow(r.id)}
                        className="border border-[rgba(255,255,255,0.18)] bg-black px-3 py-1 text-[9px] uppercase tracking-[0.15em] text-[#909090] hover:border-[rgba(255,255,255,0.3)]"
                      >
                        Uygula
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="border-b border-[rgba(255,255,255,0.14)] pb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#5a5a5a]">
            Spor haberleri
          </h2>
          <ul className="mt-0 divide-y divide-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.14)] border-t-0">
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
