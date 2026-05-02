import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../context/SessionContext';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime';

type QuestionRow = {
  id: string;
  text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  category: string;
  type: string;
  is_active: boolean;
  created_at: string;
};

type Suggestion = {
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  category: string;
};

type QuestionCommentRow = {
  id: string;
  body: string;
  user_id: string;
  created_at: string;
  is_spam: boolean;
  question_id: string;
  questions?: { id: string; text: string; type: string } | { id: string; text: string; type: string }[] | null;
};

const categories = ['gundem', 'ekonomi', 'spor', 'dunya', 'teknoloji', 'siyaset'] as const;

function firstRel<T>(v: T | T[] | null | undefined): T | null {
  if (v == null) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export default function QuestionsPage() {
  const { accessToken } = useSession();
  const [mainTab, setMainTab] = useState<'sorular' | 'yorumlar'>('sorular');
  const [typeTab, setTypeTab] = useState<'nabiz' | 'arena'>('nabiz');

  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [modRows, setModRows] = useState<QuestionCommentRow[]>([]);
  const [modSelected, setModSelected] = useState<Record<string, boolean>>({});
  const [modBusy, setModBusy] = useState(false);

  const [drawerQuestionId, setDrawerQuestionId] = useState<string | null>(null);
  const [drawerComments, setDrawerComments] = useState<
    Array<{ id: string; body: string; user_id: string; created_at: string; is_spam: boolean }>
  >([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [question, setQuestion] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('gundem');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [busySuggest, setBusySuggest] = useState(false);
  const [aiPickOpen, setAiPickOpen] = useState(false);

  const isArena = typeTab === 'arena';

  const loadQuestions = useCallback(async () => {
    const { data, error } = await supabase
      .from('questions')
      .select('id, text, option_a, option_b, option_c, category, type, is_active, created_at')
      .eq('type', typeTab)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) {
      setMsg(error.message);
      return;
    }
    setRows((data ?? []) as QuestionRow[]);
  }, [typeTab]);

  const loadModerationQueue = useCallback(async () => {
    const { data, error } = await supabase
      .from('question_comments')
      .select(
        'id, body, user_id, created_at, is_spam, question_id, questions(id, text, type)',
      )
      .order('created_at', { ascending: false })
      .limit(400);
    if (error) {
      setMsg(error.message);
      setModRows([]);
      return;
    }
    setModRows((data ?? []) as QuestionCommentRow[]);
    setModSelected({});
  }, []);

  const loadDrawerComments = useCallback(async (qid: string) => {
    setDrawerLoading(true);
    setDrawerError('');
    try {
      const { data, error } = await supabase
        .from('question_comments')
        .select('id, body, user_id, created_at, is_spam')
        .eq('question_id', qid)
        .order('created_at', { ascending: false })
        .limit(250);
      if (error) throw new Error(error.message);
      setDrawerComments(
        (data ?? []) as Array<{
          id: string;
          body: string;
          user_id: string;
          created_at: string;
          is_spam: boolean;
        }>,
      );
    } catch (e) {
      setDrawerError(e instanceof Error ? e.message : 'Yorumlar yüklenemedi');
      setDrawerComments([]);
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  useEffect(() => {
    setMsg('');
  }, [mainTab, typeTab]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    if (mainTab !== 'yorumlar') return;
    void loadModerationQueue();
  }, [mainTab, loadModerationQueue]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      if (mainTab === 'sorular') void loadQuestions();
      else void loadModerationQueue();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [mainTab, loadQuestions, loadModerationQueue]);

  useEffect(() => {
    if (!drawerQuestionId) {
      setDrawerComments([]);
      setDrawerError('');
      return;
    }
    void loadDrawerComments(drawerQuestionId);
  }, [drawerQuestionId, loadDrawerComments]);

  useSupabaseRealtime('questions', () => {
    if (mainTab !== 'sorular') return;
    void loadQuestions();
  });

  useSupabaseRealtime('question_comments', () => {
    if (mainTab === 'yorumlar') {
      void loadModerationQueue();
      return;
    }
    if (drawerQuestionId) {
      void loadDrawerComments(drawerQuestionId);
    }
  });

  const selectedModIds = useMemo(
    () => Object.entries(modSelected).filter(([, v]) => v).map(([k]) => k),
    [modSelected],
  );

  const addQuestion = async (payload?: Partial<Suggestion>) => {
    const q = (payload?.question ?? question).trim();
    const a = (payload?.option_a ?? optionA).trim();
    const b = (payload?.option_b ?? optionB).trim();
    const cRaw = (payload?.option_c ?? optionC).trim();
    const cat = ((payload?.category ?? category) as (typeof categories)[number]) || 'gundem';
    if (!q || !a || !b) {
      setMsg('Soru ve A/B şıkları zorunlu.');
      return;
    }
    const optionCVal = typeTab === 'arena' ? '' : cRaw;
    if (typeTab === 'nabiz' && !optionCVal) {
      setMsg('Nabız anketinde üçüncü şık (C) metni zorunlu.');
      return;
    }
    if (!accessToken) {
      setMsg('Oturum anahtarı yok; soru ekleme API’si için yeniden giriş yapın.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/insert-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          text: q,
          option_a: a,
          option_b: b,
          option_c: typeTab === 'arena' ? '' : optionCVal,
          category: cat,
          type: typeTab,
        }),
      });
      const text = await res.text();
      let parsed: { ok?: boolean; error?: string } = {};
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        throw new Error('Sunucu geçersiz JSON döndü');
      }
      if (!res.ok) {
        throw new Error(parsed.error ?? `Ekleme başarısız (${res.status})`);
      }
      if (!payload) {
        setQuestion('');
        setOptionA('');
        setOptionB('');
        setOptionC('');
      }
      setMsg('Soru eklendi.');
      void loadQuestions();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Kayıt eklenemedi');
    } finally {
      setBusy(false);
    }
  };

  const deleteQuestion = async (id: string) => {
    if (!accessToken) {
      setMsg('Oturum anahtarı yok; silme API’si için yeniden giriş yapın.');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/delete-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id }),
      });
      const text = await res.text();
      let parsed: { ok?: boolean; error?: string } = {};
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        throw new Error('Sunucu geçersiz JSON döndü');
      }
      if (!res.ok) {
        throw new Error(parsed.error ?? `Silme başarısız (${res.status})`);
      }
      setMsg('Soru ve bağlı tüm veriler (yorumlar, cevaplar, ilgili ihbarlar) atomik olarak silindi.');
      setDrawerQuestionId((cur) => (cur === id ? null : cur));
      void loadQuestions();
      void loadModerationQueue();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Ağ hatası');
    } finally {
      setBusy(false);
    }
  };

  const runModerationApi = async (action: 'delete' | 'spam_true' | 'spam_false', ids: string[]) => {
    if (!accessToken) {
      setMsg('Oturum anahtarı yok.');
      return;
    }
    if (!ids.length) {
      setMsg('Önce yorum seçin.');
      return;
    }
    setModBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/moderate-question-comments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action, ids }),
      });
      const text = await res.text();
      let parsed: { ok?: boolean; affected?: number; error?: string } = {};
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        throw new Error('Sunucu geçersiz JSON döndü');
      }
      if (!res.ok) throw new Error(parsed.error ?? `İşlem başarısız (${res.status})`);
      setMsg(
        action === 'delete'
          ? `${parsed.affected ?? ids.length} yorum silindi.`
          : `Spam durumu güncellendi (${parsed.affected ?? ids.length}).`,
      );
      setModSelected({});
      void loadModerationQueue();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Moderasyon isteği başarısız');
    } finally {
      setModBusy(false);
    }
  };

  const suggest = async (target: 'nabiz' | 'arena') => {
    setTypeTab(target);
    setAiPickOpen(false);
    setBusySuggest(true);
    setMsg('');
    try {
      const res = await fetch('/api/suggest-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ target }),
      });
      const text = await res.text();
      let parsed: { items?: Suggestion[]; error?: string } = {};
      try {
        parsed = text ? (JSON.parse(text) as typeof parsed) : {};
      } catch {
        throw new Error('Öneri yanıtı çözülemedi');
      }
      if (!res.ok) throw new Error(parsed.error ?? 'Soru önerileri alınamadı');
      setSuggestions(parsed.items ?? []);
      setMsg((parsed.items?.length ?? 0) > 0 ? 'AI önerileri hazır.' : 'Öneri bulunamadı.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Ağ hatası');
    } finally {
      setBusySuggest(false);
    }
  };

  const tabBtn = (active: boolean) =>
    `border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] ${
      active
        ? 'border-[rgba(255,255,255,0.35)] bg-[#0a0a0a] text-[#e8e8e8]'
        : 'border-[rgba(255,255,255,0.12)] bg-black text-[#666] hover:border-[rgba(255,255,255,0.2)]'
    }`;

  const drawerTitle = rows.find((r) => r.id === drawerQuestionId)?.text ?? 'Soru yorumları';

  return (
    <div className="min-h-full bg-black px-6 py-6">
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[rgba(255,255,255,0.12)] pb-4">
        <button type="button" className={tabBtn(mainTab === 'sorular')} onClick={() => setMainTab('sorular')}>
          Sorular / Anketler
        </button>
        <button type="button" className={tabBtn(mainTab === 'yorumlar')} onClick={() => setMainTab('yorumlar')}>
          Yorum Moderasyonu
        </button>
      </div>

      {mainTab === 'yorumlar' ? (
        <div className="space-y-4">
          <p className="font-sans text-[12px] text-[#6f6f6f]">
            Kaynak: <span className="font-mono">public.question_comments</span> — soru başına FK ile bağlı; toplu
            silme ve spam işaretleme service role API ile yapılır (016 migrasyonu + SUPABASE_SERVICE_ROLE_KEY).
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={modBusy || !selectedModIds.length}
              onClick={() => void runModerationApi('delete', selectedModIds)}
              className="border border-[rgba(255,120,120,0.45)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d6a0a0] disabled:opacity-40"
            >
              Seçileni sil
            </button>
            <button
              type="button"
              disabled={modBusy || !selectedModIds.length}
              onClick={() => void runModerationApi('spam_true', selectedModIds)}
              className="border border-[rgba(255,200,120,0.4)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d6c4a0] disabled:opacity-40"
            >
              Spam işaretle
            </button>
            <button
              type="button"
              disabled={modBusy || !selectedModIds.length}
              onClick={() => void runModerationApi('spam_false', selectedModIds)}
              className="border border-[rgba(180,220,255,0.35)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#a8c4e6] disabled:opacity-40"
            >
              Spam kaldır
            </button>
            <button
              type="button"
              disabled={modBusy}
              onClick={() => {
                const all: Record<string, boolean> = {};
                modRows.forEach((r) => {
                  all[r.id] = true;
                });
                setModSelected(all);
              }}
              className="border border-[rgba(255,255,255,0.18)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#888] disabled:opacity-40"
            >
              Tümünü seç
            </button>
            <button
              type="button"
              disabled={modBusy}
              onClick={() => setModSelected({})}
              className="border border-[rgba(255,255,255,0.12)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#555] disabled:opacity-40"
            >
              Seçimi temizle
            </button>
          </div>
          <ul className="space-y-2">
            {modRows.map((r) => {
              const q = firstRel(r.questions);
              return (
                <li key={r.id} className="flex gap-3 border border-[rgba(255,255,255,0.12)] p-3">
                  <input
                    type="checkbox"
                    checked={Boolean(modSelected[r.id])}
                    onChange={(e) => setModSelected((s) => ({ ...s, [r.id]: e.target.checked }))}
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-[14px] text-[#e2e2e2]">{r.body}</p>
                    <p className="mt-2 font-mono text-[10px] text-[#6a6a6a]">
                      Soru ({q?.type ?? '?'}) · {(q?.text ?? r.question_id).slice(0, 80)}
                      {(q?.text ?? '').length > 80 ? '…' : ''}
                      <span className="text-[#555]"> · {new Date(r.created_at).toLocaleString('tr-TR')}</span>
                      {r.is_spam ? (
                        <span className="ml-2 text-[#c9a227]">[SPAM]</span>
                      ) : null}
                    </p>
                  </div>
                </li>
              );
            })}
            {!modRows.length ? (
              <li className="border border-[rgba(255,255,255,0.1)] p-4 font-mono text-[11px] text-[#777]">
                Henüz soru yorumu yok veya 016 migrasyonu / tablo eksik.
              </li>
            ) : null}
          </ul>
          {msg ? <p className="font-mono text-[11px] text-[#9a9a9a]">{msg}</p> : null}
        </div>
      ) : (
        <div className="grid min-h-full gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section className="border border-[rgba(255,255,255,0.16)] bg-black p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#8b8b8b]">SORULAR</p>
            <p className="mt-2 font-sans text-[12px] text-[#6f6f6f]">
              <span className="font-mono">Arena</span>: yalnızca iki şık (A/B),{' '}
              <span className="font-mono">Nabız</span>: üçüncü şık (C) açık. Kaynak{' '}
              <span className="font-mono">public.questions</span> + indeks{' '}
              <span className="font-mono">(type, is_active, created_at)</span>.
            </p>
            <div className="mt-4 flex gap-2">
              <button type="button" className={tabBtn(typeTab === 'nabiz')} onClick={() => setTypeTab('nabiz')}>
                Nabız
              </button>
              <button type="button" className={tabBtn(typeTab === 'arena')} onClick={() => setTypeTab('arena')}>
                Arena
              </button>
            </div>
            <p className="mt-3 font-mono text-[10px] text-[#5a5a5a]">
              Aktif <span className="font-mono">type</span>:{' '}
              <span className="text-[#9a9a9a]">{typeTab.toUpperCase()}</span>
            </p>
            <div className="mt-4 space-y-3">
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Soru metni"
                rows={3}
                className="w-full resize-none border border-[rgba(255,255,255,0.16)] bg-black px-3 py-2 font-sans text-[13px] text-[#d0d0d0]"
              />
              <input
                value={optionA}
                onChange={(e) => setOptionA(e.target.value)}
                placeholder={isArena ? 'A — birinci kutup' : 'A şıkkı'}
                className="w-full border border-[rgba(255,255,255,0.16)] bg-black px-3 py-2 font-sans text-[13px] text-[#d0d0d0]"
              />
              <input
                value={optionB}
                onChange={(e) => setOptionB(e.target.value)}
                placeholder={isArena ? 'B — ikinci kutup' : 'B şıkkı'}
                className="w-full border border-[rgba(255,255,255,0.16)] bg-black px-3 py-2 font-sans text-[13px] text-[#d0d0d0]"
              />
              {!isArena ? (
                <input
                  value={optionC}
                  onChange={(e) => setOptionC(e.target.value)}
                  placeholder="C şıkkı (Nabız)"
                  className="w-full border border-[rgba(255,255,255,0.16)] bg-black px-3 py-2 font-sans text-[13px] text-[#d0d0d0]"
                />
              ) : (
                <p className="font-mono text-[10px] text-[#5a5a5a]">Arena: C şıkkı kapalı (yalnız A/B).</p>
              )}
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as (typeof categories)[number])}
                className="w-full border border-[rgba(255,255,255,0.16)] bg-black px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#b9b9b9]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                disabled={busy}
                onClick={() => void addQuestion()}
                className="flex-1 border border-[rgba(255,255,255,0.2)] bg-black py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#d0d0d0] disabled:opacity-40"
              >
                Yeni Soru Ekle
              </button>
              <button
                disabled={busySuggest}
                onClick={() => setAiPickOpen(true)}
                className="flex-1 border border-[rgba(255,255,255,0.2)] bg-black py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#9fb5d8] disabled:opacity-40"
              >
                {busySuggest ? '...' : 'AI Soru Üret'}
              </button>
            </div>
            {aiPickOpen ? (
              <div className="mt-4 space-y-2 border border-[rgba(255,255,255,0.18)] p-3">
                <p className="font-sans text-[13px] leading-snug text-[#c8c8c8]">
                  Nabız&apos;ın o elit tarzında mı, yoksa Arena&apos;nın o sert/sokak tarzında mı soru üreteyim?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busySuggest}
                    onClick={() => void suggest('nabiz')}
                    className="flex-1 border border-[rgba(255,255,255,0.2)] py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d0d0d0]"
                  >
                    Nabız — multi-choice
                  </button>
                  <button
                    type="button"
                    disabled={busySuggest}
                    onClick={() => void suggest('arena')}
                    className="flex-1 border border-[rgba(255,255,255,0.2)] py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d6b0a0]"
                  >
                    Arena — binary
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAiPickOpen(false)}
                  className="w-full border border-[rgba(255,255,255,0.1)] py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#666]"
                >
                  Vazgeç
                </button>
              </div>
            ) : null}
            {!!suggestions.length && (
              <div className="mt-4 space-y-2 border border-[rgba(255,255,255,0.12)] p-3">
                {suggestions.map((s, i) => (
                  <button
                    key={`${s.question}-${i}`}
                    onClick={() => void addQuestion(s)}
                    className="block w-full border border-[rgba(255,255,255,0.12)] p-2 text-left hover:bg-[#0a0a0a]"
                  >
                    <p className="font-sans text-[13px] text-[#d8d8d8]">{s.question}</p>
                    <p className="mt-1 font-mono text-[10px] text-[#888]">
                      {s.option_a} / {s.option_b}
                      {s.option_c?.trim() ? ` / ${s.option_c}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
            {msg && mainTab === 'sorular' ? (
              <p className="mt-3 font-mono text-[11px] text-[#9a9a9a]">{msg}</p>
            ) : null}
          </section>

          <section className="border border-[rgba(255,255,255,0.16)] bg-black p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#8b8b8b]">
              Mevcut sorular — {typeTab === 'nabiz' ? 'Nabız' : 'Arena'}
            </p>
            <ul className="mt-4 space-y-2">
              {rows.map((r) => (
                <li key={r.id} className="border border-[rgba(255,255,255,0.12)] p-3">
                  <button
                    type="button"
                    onClick={() => setDrawerQuestionId(r.id)}
                    className="w-full text-left"
                  >
                    <p className="font-sans text-[14px] text-[#e2e2e2] underline-offset-2 hover:underline">
                      {r.text}
                    </p>
                    <p className="mt-2 font-mono text-[10px] text-[#8a8a8a]">
                      A: {r.option_a} | B: {r.option_b}
                      {r.type === 'nabiz' ? ` | C: ${r.option_c?.trim() ? r.option_c : '-'}` : ''}
                    </p>
                  </button>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#666]">
                      {r.category} · {r.type} · {r.is_active ? 'aktif' : 'pasif'}
                    </span>
                    <button
                      onClick={() => void deleteQuestion(r.id)}
                      disabled={busy}
                      className="border border-[rgba(255,120,120,0.35)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d6a0a0] disabled:opacity-40"
                    >
                      Sil
                    </button>
                  </div>
                </li>
              ))}
              {!rows.length ? (
                <li className="border border-[rgba(255,255,255,0.1)] p-4 font-mono text-[11px] text-[#777]">
                  Kayıt yok — migrasyon 014 + 016 uygulayın.
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      )}

      {drawerQuestionId ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-hidden border border-[rgba(255,255,255,0.2)] bg-black shadow-2xl">
            <div className="flex items-start justify-between border-b border-[rgba(255,255,255,0.12)] px-4 py-3">
              <div className="min-w-0 pr-2">
                <p id="drawer-title" className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#666]">
                  Soru yorumları
                </p>
                <p className="mt-1 line-clamp-3 font-sans text-[14px] text-[#e4e4e4]">{drawerTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerQuestionId(null)}
                className="shrink-0 border border-[rgba(255,255,255,0.2)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#999]"
              >
                Kapat
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
              {drawerLoading ? (
                <p className="font-mono text-[11px] text-[#777]">Yorumlar yükleniyor…</p>
              ) : drawerError ? (
                <p className="font-mono text-[11px] text-[#c08080]">{drawerError}</p>
              ) : (
                <ul className="space-y-3">
                  {drawerComments.map((c) => (
                    <li key={c.id} className="border border-[rgba(255,255,255,0.1)] p-2">
                      <p className="font-sans text-[13px] text-[#d8d8d8]">{c.body}</p>
                      <p className="mt-1 font-mono text-[9px] text-[#555]">
                        {new Date(c.created_at).toLocaleString('tr-TR')}
                        {c.is_spam ? <span className="text-[#c9a227]"> · spam</span> : null}
                      </p>
                    </li>
                  ))}
                  {!drawerComments.length ? (
                    <li className="font-mono text-[11px] text-[#666]">Bu soruya henüz yorum yok.</li>
                  ) : null}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
