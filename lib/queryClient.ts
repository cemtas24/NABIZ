import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,           // 1 min fresh
      gcTime: 5 * 60 * 1000,          // 5 min cache
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 1,
    },
  },
});

export const QUERY_KEYS = {
  news: {
    all: ['news'] as const,
    feed: (category?: string) => ['news', 'feed', category ?? 'all'] as const,
    breaking: ['news', 'breaking'] as const,
    trending: ['news', 'trending'] as const,
    detail: (id: string) => ['news', 'detail', id] as const,
    votes: (newsId: string) => ['news', 'votes', newsId] as const,
  },
  pulse: {
    all: ['pulse'] as const,
    results: (questionId: string) => ['pulse', 'results', questionId] as const,
  },
  games: {
    wordle: ['games', 'wordle'] as const,
    quiz: ['games', 'quiz'] as const,
    predictions: ['games', 'predictions'] as const,
    leaderboard: ['games', 'leaderboard'] as const,
    leaderboardSector: (action: string) => ['games', 'leaderboard', action] as const,
    stock: ['games', 'stock'] as const,
    stockAnswers: (userId: string) => ['games', 'stock', 'answers', userId] as const,
  },
  user: {
    profile: (id: string) => ['user', 'profile', id] as const,
    friends: (id: string) => ['user', 'friends', id] as const,
    badges: (id: string) => ['user', 'badges', id] as const,
  },
  weather: (lat: number | null, lon: number | null) => ['weather', lat, lon] as const,
} as const;
