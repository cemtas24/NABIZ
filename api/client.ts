import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (__DEV__ && (!supabaseUrl || !supabaseAnonKey)) {
  console.warn('[Supabase] Missing env vars. Check your .env file.');
}

let _client: ReturnType<typeof createClient> | null = null;

export function getSupabaseClient() {
  if (!_client) {
    _client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return _client;
}

// Typed client for auth operations
export const db = getSupabaseClient();

// Untyped query client — avoids `never` on all .from() calls
// when no Database generic is provided to createClient.
export const q: SupabaseClient<any> = db as SupabaseClient<any>;

export function logApiError(source: string, error: unknown): void {
  if (__DEV__) {
    console.error(`[API:${source}]`, error);
  }
}

export async function rpc(fn: string, params: Record<string, unknown>): Promise<void> {
  const { error } = await (db as any).rpc(fn, params);
  if (error) throw error;
}
