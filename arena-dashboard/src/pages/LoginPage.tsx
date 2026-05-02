import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext';

const inputFrame =
  'mt-1 w-full border border-[rgba(192,192,198,0.35)] bg-black px-3 py-2.5 font-mono text-sm text-[#c8c8ce] outline-none shadow-[inset_0_0_0_1px_rgba(0,0,0,0.4)] placeholder:text-[#4a4a4a] focus:border-[rgba(220,220,228,0.55)]';

type Props = { sessionBusy?: boolean };

export default function LoginPage({ sessionBusy = false }: Props) {
  const { signIn, session } = useSession();
  const navigate = useNavigate();
  const redirectedRef = useRef(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const configured = Boolean(
    import.meta.env.VITE_SUPABASE_URL?.trim() && import.meta.env.VITE_SUPABASE_ANON_KEY?.trim(),
  );

  useEffect(() => {
    if (!session || redirectedRef.current) return;
    redirectedRef.current = true;
    navigate('/taslaklar', { replace: true });
  }, [session, navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!configured) {
      setErr('Supabase yapılandırması eksik (.env içinde VITE_SUPABASE_*).');
      return;
    }
    setBusy(true);
    try {
      const r = await signIn(email.trim(), password);
      if (r.error) {
        setErr(r.error);
        return;
      }
      if (!redirectedRef.current) {
        redirectedRef.current = true;
        navigate('/taslaklar', { replace: true });
      }
      return;
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Giriş sırasında beklenmeyen hata.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-black px-6 py-10">
      {sessionBusy ? (
        <div className="pointer-events-none absolute inset-x-0 top-6 text-center font-mono text-[9px] uppercase tracking-[0.28em] text-[#5a5a5a]">
          Oturum kontrol ediliyor…
        </div>
      ) : null}

      <div className="w-full max-w-sm border border-[rgba(200,200,208,0.38)] bg-black p-8 shadow-[0_0_0_1px_rgba(0,0,0,1)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[#6e6e6e]">NABIZ PANEL</p>
        <h1 className="mt-2 font-mono text-lg uppercase tracking-[0.18em] text-[#d8d8dc]">Kontrol paneli</h1>
        <p className="mt-3 font-editorial text-sm leading-relaxed text-[#5a5a5a]">Yalnızca yetkili admin hesabı.</p>

        {!configured ? (
          <p className="mt-4 border border-[rgba(180,140,80,0.35)] bg-[#0a0806] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#9a8060]">
            Veritabanı anahtarları yok; aşağıdaki alanlar yine de kullanılabilir. .env dosyasına VITE_SUPABASE_URL ve
            VITE_SUPABASE_ANON_KEY ekleyip sunucuyu yeniden başlatın.
          </p>
        ) : null}

        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6a6a6e]">E-posta</label>
            <input
              className={inputFrame}
              autoComplete="email"
              name="email"
              placeholder="admin@…"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
          <div>
            <label className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6a6a6e]">Şifre</label>
            <input
              type="password"
              className={inputFrame}
              autoComplete="current-password"
              name="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </div>
          {err ? (
            <p className="max-h-64 overflow-y-auto whitespace-pre-wrap border border-[rgba(140,90,90,0.35)] bg-[#0c0808] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#a08080]">
              {err}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy || sessionBusy}
            className="w-full border border-[rgba(200,200,208,0.4)] bg-black py-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#d0d0d4] hover:border-[rgba(230,230,236,0.55)] hover:bg-[#080808] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? '…' : 'Giriş'}
          </button>
        </form>
      </div>
    </div>
  );
}
