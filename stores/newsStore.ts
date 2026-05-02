import { create } from 'zustand';
import { fetchNewsFeed, fetchBreakingNews, fetchTrendingNews } from '../api/news';
import type { News } from '../types';

interface NewsState {
  feed: News[];
  breaking: News[];
  trending: News[];
  selectedCategory: string | null;
  loading: boolean;
  error: string | null;

  fetchFeed: (category?: string) => Promise<void>;
  fetchBreaking: () => Promise<void>;
  fetchTrending: () => Promise<void>;
  setCategory: (cat: string | null) => void;
  /** Realtime INSERT: yeni haberi feed başına al (kategori filtresiyle uyumlu). */
  prependNewsFromRealtime: (incoming: News) => void;
  updateReaderCount: (newsId: string, delta: number) => void;
  updateVote: (newsId: string, option: 'a' | 'b', userId: string) => void;
}

export const useNewsStore = create<NewsState>((set, get) => ({
  feed: [],
  breaking: [],
  trending: [],
  selectedCategory: null,
  loading: false,
  error: null,

  fetchFeed: async (category) => {
    set({ loading: true, error: null });
    try {
      const data = await fetchNewsFeed(category ?? undefined);
      set({ feed: data, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  fetchBreaking: async () => {
    try {
      const data = await fetchBreakingNews();
      set({ breaking: data });
    } catch {
      // non-blocking
    }
  },

  fetchTrending: async () => {
    try {
      const data = await fetchTrendingNews();
      set({ trending: data });
    } catch {
      // non-blocking
    }
  },

  setCategory: (cat) => {
    set({ selectedCategory: cat });
    get().fetchFeed(cat ?? undefined);
  },

  prependNewsFromRealtime: (incoming) => {
    const id = String(incoming?.id ?? '');
    if (!id) return;
    set((state) => {
      const cat = state.selectedCategory;
      if (cat && incoming.category !== cat) return state;
      if (state.feed.some((n) => n.id === id)) return state;
      const merged = dedupeNewsById([incoming, ...state.feed]);
      return { feed: sortNewsStrict(merged).slice(0, 400) };
    });
  },

  updateReaderCount: (newsId, delta) => {
    set((state) => ({
      feed: state.feed.map((n) =>
        n.id === newsId ? { ...n, reader_count: Math.max(0, n.reader_count + delta) } : n
      ),
      trending: state.trending.map((n) =>
        n.id === newsId ? { ...n, reader_count: Math.max(0, n.reader_count + delta) } : n
      ),
    }));
  },

  updateVote: (newsId, option, _userId) => {
    set((state) => ({
      feed: state.feed.map((n) => {
        if (n.id !== newsId) return n;
        return {
          ...n,
          user_vote: option,
          vote_a_count: (n.vote_a_count ?? 0) + (option === 'a' ? 1 : 0),
          vote_b_count: (n.vote_b_count ?? 0) + (option === 'b' ? 1 : 0),
        };
      }),
    }));
  },
}));
