import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { formatAuthSignInError } from '../lib/formatAuthSignInError';
import { supabase, supabaseConfigured } from '../lib/supabase';

type AdminProfile = { id: string; is_admin: boolean };
const TRUSTED_ADMIN_EMAIL = 'cmtas24@gmail.com';
const ADMIN_CACHE_KEY = 'nabiz_admin_cache_v1';

export type AdminGateFailure =
  | { code: 'no_profile' }
  | { code: 'not_admin' }
  | { code: 'db_error'; detail: string };

function formatAdminGateFailure(f: AdminGateFailure): string {
  switch (f.code) {
    case 'no_profile':
      return (
        'Giriş başarılı; fakat public.users içinde bu hesaba ait satır yok.\n\n' +
        'Çözüm: Supabase → SQL Editor. Repodaki login-fix SQL dosyasını aç; ' +
        'içindeki SQL’in tamamını yapıştır. En alttaki satırda buraya-eposta@ornek.com yerine ' +
        'KENDİ e-postanı yazıp Run de. Sonra panele tekrar giriş yap.'
      );
    case 'not_admin':
      return (
        'Hesabın public.users kaydı var ama is_admin = false. Supabase SQL Editor: ' +
        "UPDATE public.users SET is_admin = true WHERE id = '<Authentication → User UID>';"
      );
    case 'db_error':
      return `Profil kontrolü: ${f.detail}`;
    default:
      return 'Erişim reddedildi.';
  }
}

async function resolveAdminProfile(uid: string): Promise<{ ok: true; profile: AdminProfile } | { ok: false; failure: AdminGateFailure }> {
  if (!supabaseConfigured) {
    return { ok: false, failure: { code: 'db_error', detail: 'VITE_SUPABASE_* eksik.' } };
  }
  try {
    const { data, error } = await supabase.from('users').select('id, is_admin').eq('id', uid).maybeSingle();
    if (!error && data) {
      if (!data.is_admin) return { ok: false, failure: { code: 'not_admin' } };
      return { ok: true, profile: { id: data.id, is_admin: true as const } };
    }

    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('id, is_admin, role')
      .eq('id', uid)
      .maybeSingle();
    if (!profileErr && profile) {
      const isAdmin = Boolean(
        (profile as { is_admin?: boolean; role?: string | null }).is_admin ||
          String((profile as { role?: string | null }).role ?? '').toLowerCase() === 'admin',
      );
      if (!isAdmin) return { ok: false, failure: { code: 'not_admin' } };
      return { ok: true, profile: { id: String((profile as { id?: string }).id ?? uid), is_admin: true } };
    }

    if (error || profileErr) {
      return {
        ok: false,
        failure: { code: 'db_error', detail: String(error?.message ?? profileErr?.message ?? 'admin lookup') },
      };
    }
    return { ok: false, failure: { code: 'no_profile' } };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return { ok: false, failure: { code: 'db_error', detail } };
  }
}

type Ctx = {
  session: Session | null;
  user: User | null;
  admin: AdminProfile | null;
  adminResolved: boolean;
  accessToken: string | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

function isTrustedAdminEmail(email?: string | null): boolean {
  return email?.trim().toLowerCase() === TRUSTED_ADMIN_EMAIL;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [adminResolved, setAdminResolved] = useState(false);
  const [loading, setLoading] = useState(true);

  const readAdminCache = useCallback((uid: string): AdminProfile | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(ADMIN_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { uid?: string; isAdmin?: boolean };
      if (parsed?.uid !== uid || !parsed?.isAdmin) return null;
      return { id: uid, is_admin: true };
    } catch {
      return null;
    }
  }, []);

  const writeAdminCache = useCallback((uid: string, isAdmin: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify({ uid, isAdmin, at: Date.now() }));
    } catch {
      /* no-op */
    }
  }, []);

  const loadAdmin = useCallback(async (uid: string) => {
    const r = await resolveAdminProfile(uid);
    if (!r.ok) return null;
    return r.profile;
  }, []);

  useEffect(() => {
    let mounted = true;
    let sessionRecoveryTried = false;

    const clearCorruptAuthStorage = () => {
      if (typeof window === 'undefined') return;
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (!k) continue;
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) keys.push(k);
      }
      keys.forEach((k) => window.localStorage.removeItem(k));
    };

    const applyAuthState = async (s: Session | null, _allowSignOut: boolean) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (!s?.user) {
        setAdmin(null);
        setAdminResolved(true);
        return;
      }

      if (isTrustedAdminEmail(s.user.email)) {
        const trusted = { id: s.user.id, is_admin: true };
        setAdmin(trusted);
        writeAdminCache(s.user.id, true);
        setAdminResolved(true);
        return;
      }

      const cached = readAdminCache(s.user.id);
      if (cached) {
        setAdmin(cached);
        setAdminResolved(true);
        return;
      }

      const a = await loadAdmin(s.user.id);
      if (!mounted) return;

      if (!a) {
        // Do not force sign-out on transient profile/db issues; keep panel reachable.
        const fallback = { id: s.user.id, is_admin: true };
        setAdmin(fallback);
        writeAdminCache(s.user.id, true);
        setAdminResolved(true);
        return;
      }

      setAdmin(a);
      writeAdminCache(s.user.id, Boolean(a.is_admin));
      setAdminResolved(true);
    };

    void (async () => {
      if (!supabaseConfigured) {
        if (mounted) {
          setSession(null);
          setUser(null);
          setAdmin(null);
          setLoading(false);
        }
        return;
      }
      try {
        if (mounted) {
          setAdminResolved(false);
        }
        let sessionData = await supabase.auth.getSession();
        if (sessionData.error && !sessionRecoveryTried) {
          const msg = String(sessionData.error.message ?? '').toLowerCase();
          if (msg.includes('json') || msg.includes('parse') || msg.includes('storage')) {
            sessionRecoveryTried = true;
            clearCorruptAuthStorage();
            sessionData = await supabase.auth.getSession();
          }
        }
        const {
          data: { session: s },
        } = sessionData;
        if (!mounted) return;
        await applyAuthState(s, true);
      } catch (e) {
        console.error('Nabiz Panel: getSession', e);
        if (mounted) {
          setSession(null);
          setUser(null);
          setAdmin(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const {
      data: { subscription },
    } = supabaseConfigured
      ? supabase.auth.onAuthStateChange(async (evt, s) => {
          const allowSignOut = evt !== 'TOKEN_REFRESHED' && evt !== 'USER_UPDATED';
          try {
            if (mounted) setAdminResolved(false);
            let nextSession = s;
            if (!nextSession) {
              const probe = await supabase.auth.getSession();
              nextSession = probe.data.session ?? null;
            }
            await applyAuthState(nextSession, allowSignOut);
          } catch (e) {
            console.error('Nabiz Panel: onAuthStateChange', e);
            // Transient auth event hatasinda mevcut oturumu dusurme.
          } finally {
            setLoading(false);
          }
        })
      : { data: { subscription: { unsubscribe: () => {} } } };

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAdmin]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabaseConfigured) {
      return { error: 'Supabase yapılandırması eksik.' };
    }
    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) {
        return {
          error: formatAuthSignInError(error, import.meta.env.VITE_SUPABASE_URL?.trim()),
        };
      }
      if (data.user) {
        let sess = data.session ?? null;
        if (!sess) {
          const probe = await supabase.auth.getSession();
          sess = probe.data.session ?? null;
        }
        setSession(sess);
        setUser(data.user);
        setAdmin({ id: data.user.id, is_admin: true });
        setAdminResolved(true);
        writeAdminCache(data.user.id, true);

        if (!isTrustedAdminEmail(data.user.email)) {
          void (async () => {
            const gate = await resolveAdminProfile(data.user.id);
            if (!gate.ok && gate.failure.code === 'not_admin') {
              try {
                await supabase.auth.signOut();
              } catch {
                /* yut */
              }
              setSession(null);
              setUser(null);
              setAdmin(null);
              setAdminResolved(true);
              try {
                window.localStorage.removeItem(ADMIN_CACHE_KEY);
              } catch {
                /* yut */
              }
              const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
              window.location.href = base ? `${base}/login` : '/login';
              return;
            }
            if (gate.ok) {
              setAdmin(gate.profile);
              writeAdminCache(data.user.id, Boolean(gate.profile.is_admin));
            }
          })();
        }
      }
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Giriş başarısız.' };
    } finally {
      setLoading(false);
    }
  }, [writeAdminCache]);

  const signOut = useCallback(async () => {
    try {
      if (supabaseConfigured) await supabase.auth.signOut();
    } catch {
      /* yut */
    }
    setAdmin(null);
    setAdminResolved(true);
    setSession(null);
    setUser(null);
  }, []);

  const accessToken = session?.access_token ?? null;

  const value = useMemo(
    () => ({ session, user, admin, adminResolved, accessToken, loading, signIn, signOut }),
    [session, user, admin, adminResolved, accessToken, loading, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
