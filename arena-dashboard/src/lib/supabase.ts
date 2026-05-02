import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfigured = Boolean(url && anon);

if (!supabaseConfigured) {
  console.warn('NABIZ PANEL: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY eksik.');
}

const PANEL_FETCH_TIMEOUT_MS = 55_000;

const panelFetch: typeof fetch = async (input, init) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PANEL_FETCH_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener('abort', () => ctrl.abort(), { once: true });
  }
  try {
    return await fetch(input, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
};

export const supabase = createClient(url ?? '', anon ?? '', {
  auth: {
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: { fetch: panelFetch },
});
