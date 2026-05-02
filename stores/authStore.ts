import { create } from 'zustand';
import { db } from '../api/client';
import { fetchUserById, updateUserProfile } from '../api/user';
import type { User } from '../types';
import type { Session } from '@supabase/supabase-js';
import { IS_TESTING, TEST_USER } from '../constants/testMode';

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isGuest: boolean;

  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  setGuest: (value: boolean) => void;
  fetchUser: (id: string) => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: IS_TESTING ? TEST_USER : null,
  loading: !IS_TESTING,
  isGuest: false,

  setSession: (session) => set({ session, loading: false, isGuest: false }),
  setUser: (user) => set({ user }),
  setGuest: (value) => set({ isGuest: value, loading: false }),

  fetchUser: async (id) => {
    try {
      const user = await fetchUserById(id);
      if (user) set({ user });
    } catch {
      // non-blocking — user row may not exist on first sign-in
    }
  },

  updateUser: async (updates) => {
    const { user } = get();
    if (!user) return;
    await updateUserProfile(user.id, updates);
    set({ user: { ...user, ...updates } });
  },

  signOut: async () => {
    await db.auth.signOut();
    set({ session: null, user: null, isGuest: false });
  },
}));
