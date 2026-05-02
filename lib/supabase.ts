/**
 * Backward-compatibility re-exports.
 * All business logic lives in api/. Import directly from there in new code.
 */

// Client singletons
export { db as supabase, q } from '../api/client';

// Types — single source of truth is types/index.ts
export type {
  User,
  News,
  Vote,
  VoteCounts,
  PulseQuestion,
  PulseResults,
  PulseOption,
  Prediction,
  QuizQuestion,
  WordleGame,
  WordleResult,
  Sponsor,
  LeaderboardEntry,
} from '../types';

// Legacy function aliases so existing screens don't break
export { fetchNewsFeed as getNews } from '../api/news';
export { fetchBreakingNews as getBreakingNews } from '../api/news';
export { fetchTrendingNews as getTrendingNews } from '../api/news';
export { fetchVotesForNews as getVotesForNews } from '../api/news';
export { castVote } from '../api/news';

export { fetchPulseQuestions as getPulseQuestions } from '../api/pulse';
export { answerPulse } from '../api/pulse';
export { fetchPulseResults as getPulseResults } from '../api/pulse';

export { fetchActivePredictions as getActivePredictions } from '../api/games';
export { submitPredictionAnswer as submitPrediction } from '../api/games';

export { fetchQuizForToday as getQuizForToday } from '../api/games';
export { submitQuizAnswer } from '../api/games';

export { fetchWordleForToday as getWordleForToday } from '../api/games';
export { saveWordleResult } from '../api/games';

export { fetchUserFriends as getUserFriends } from '../api/user';
export { fetchLeaderboard as getLeaderboard } from '../api/user';
export { recordDailyLogin } from '../api/user';
