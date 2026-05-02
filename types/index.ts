// ─── Domain Types ─────────────────────────────────────────────────────────────

export type NewsCategory = 'ekonomi' | 'spor' | 'gundem' | 'dunya' | 'teknoloji' | 'siyaset';
export type VoteOption = 'a' | 'b';
export type PulseOption = 'a' | 'b' | 'c';
export type QuizOption = 'a' | 'b' | 'c' | 'd';
export type AgeGroup = '18-24' | '25-34' | '35-44' | '45+';
export type SponsorPlacement = 'news_feed' | 'wordle' | 'nabiz' | 'quiz';
export type TileStatus = 'correct' | 'present' | 'absent' | 'empty';
export type StockDirection = 'up' | 'down';

// ─── User ─────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  phone: string;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
  age_group: AgeGroup | null;
  streak: number;
  total_points: number;
  last_active: string;
  created_at: string;
}

export interface LeaderboardEntry {
  id: string;
  username: string | null;
  avatar_url: string | null;
  total_points: number;
  city: string | null;
  streak: number;
}

// ─── News ─────────────────────────────────────────────────────────────────────

export interface News {
  id: string;
  title: string;
  summary: string | null;
  /** Panel AI pırlanta özet; yoksa `summary` kullanılır. */
  app_summary?: string | null;
  /** Sosyal şablon manşeti. */
  social_headline?: string | null;
  content: string;
  category: NewsCategory;
  /** Orijinal makale URL; mükerrer önleme (Supabase unique, isteğe bağlı). */
  source_url?: string | null;
  image_url: string | null;
  is_breaking: boolean;
  show_polling: boolean;
  reader_count: number;
  vote_a_count: number;
  vote_b_count: number;
  vote_a_label: string | null;
  vote_b_label: string | null;
  published_at: string;
  created_at: string;
  user_vote?: VoteOption | null;
}

export interface Vote {
  id: string;
  news_id: string;
  user_id: string;
  option: VoteOption;
  created_at: string;
}

export interface VoteCounts {
  a: number;
  b: number;
}

// ─── Pulse ────────────────────────────────────────────────────────────────────

export interface PulseQuestion {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string | null;
  /** Nabız elit anket vs Arena toplumsal anket (Supabase `app` sütunu). */
  app?: 'nabiz' | 'arena';
  category: string;
  active: boolean;
  count_a: number;
  count_b: number;
  count_c: number;
  expires_at: string | null;
  created_at: string;
  user_answer?: PulseOption | null;
  results?: PulseResults;
  /** Haber görseli / Gemini ambient — kartta çok soluk blur arka plan için */
  ambient_image_url?: string | null;
}

export interface PulseResults {
  total: number;
  a: number;
  b: number;
  c: number;
  by_city?: Record<string, { a: number; b: number; c: number }>;
  by_age?: Record<string, { a: number; b: number; c: number }>;
}

// ─── Predictions ──────────────────────────────────────────────────────────────

export interface Prediction {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string | null;
  correct_answer: string | null;
  expires_at: string;
  created_at: string;
  user_answer?: string | null;
  participant_count?: number;
}

// ─── Quiz ─────────────────────────────────────────────────────────────────────

export interface QuizQuestion {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct: QuizOption;
  news_id: string | null;
  date: string;
  order_num: number;
}

// ─── Wordle ───────────────────────────────────────────────────────────────────

export interface WordleGame {
  id: string;
  word: string;
  date: string;
}

export interface WordleResult {
  id: string;
  user_id: string;
  date: string;
  attempts: number;
  solved: boolean;
}

// ─── Stock Game (Borsa Nabzı) ─────────────────────────────────────────────────

export interface StockGame {
  id: string;
  symbol: string;
  display_name: string;
  ref_price: number;
  close_price: number | null;
  result: StockDirection | null;
  date: string;
  closes_at: string | null;
}

export interface StockAnswer {
  id: string;
  game_id: string;
  user_id: string;
  prediction: StockDirection;
  is_correct: boolean | null;
  points_earned: number;
  created_at: string;
}

// ─── Sponsor ──────────────────────────────────────────────────────────────────

export interface Sponsor {
  id: string;
  brand_name: string;
  logo_url: string | null;
  title: string;
  description: string | null;
  url: string | null;
  placement: SponsorPlacement;
  active: boolean;
}

// ─── Finance ──────────────────────────────────────────────────────────────────

export interface FinanceTicker {
  label: string;
  value: string;
  change: string;
  isPositive: boolean;
}

// ─── Weather ─────────────────────────────────────────────────────────────────

export interface WeatherData {
  city: string;
  temp: number;
  feels_like: number;
  description: string;
  icon: string;
  humidity: number;
  wind_speed: number;
}

// ─── API Layer ────────────────────────────────────────────────────────────────

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
  hasMore: boolean;
}
