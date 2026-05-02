import { create } from 'zustand';
import { fetchWordleForToday, fetchQuizForToday, fetchActivePredictions } from '../api/games';
import type { QuizQuestion, WordleGame, Prediction } from '../types';

interface GameState {
  // Wordle
  wordleGame: WordleGame | null;
  wordleGuesses: string[];
  wordleStatuses: Array<Array<'correct' | 'present' | 'absent' | 'empty'>>;
  wordleSolved: boolean;
  wordleFinished: boolean;
  wordleCurrentAttempt: number;

  // Quiz
  quizQuestions: QuizQuestion[];
  quizCurrentIndex: number;
  quizAnswers: Record<string, string>;
  quizScore: number;
  quizFinished: boolean;

  // Predictions
  predictions: Prediction[];
  userPredictions: Record<string, string>;

  // Loading
  loadingWordle: boolean;
  loadingQuiz: boolean;
  loadingPredictions: boolean;

  // Actions
  fetchWordle: () => Promise<void>;
  makeGuess: (guess: string) => void;
  fetchQuiz: () => Promise<void>;
  answerQuiz: (questionId: string, answer: string) => void;
  nextQuizQuestion: () => void;
  fetchPredictions: () => Promise<void>;
  submitPredictionAnswer: (predictionId: string, answer: string) => void;
}

function evaluateGuess(guess: string, target: string): Array<'correct' | 'present' | 'absent'> {
  const result: Array<'correct' | 'present' | 'absent'> = Array(5).fill('absent');
  const targetChars = target.split('');
  const guessChars = guess.split('');
  const used = Array(5).fill(false);

  for (let i = 0; i < 5; i++) {
    if (guessChars[i] === targetChars[i]) {
      result[i] = 'correct';
      used[i] = true;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    for (let j = 0; j < 5; j++) {
      if (!used[j] && guessChars[i] === targetChars[j]) {
        result[i] = 'present';
        used[j] = true;
        break;
      }
    }
  }

  return result;
}

export const useGameStore = create<GameState>((set, get) => ({
  wordleGame: null,
  wordleGuesses: [],
  wordleStatuses: [],
  wordleSolved: false,
  wordleFinished: false,
  wordleCurrentAttempt: 0,

  quizQuestions: [],
  quizCurrentIndex: 0,
  quizAnswers: {},
  quizScore: 0,
  quizFinished: false,

  predictions: [],
  userPredictions: {},

  loadingWordle: false,
  loadingQuiz: false,
  loadingPredictions: false,

  fetchWordle: async () => {
    set({ loadingWordle: true });
    try {
      const game = await fetchWordleForToday();
      set({
        wordleGame: game,
        wordleGuesses: [],
        wordleStatuses: [],
        wordleSolved: false,
        wordleFinished: false,
        wordleCurrentAttempt: 0,
        loadingWordle: false,
      });
    } catch {
      set({ loadingWordle: false });
    }
  },

  makeGuess: (guess) => {
    const { wordleGame, wordleGuesses, wordleStatuses, wordleCurrentAttempt } = get();
    if (!wordleGame || wordleGuesses.length >= 6) return;

    const upperGuess = guess.toUpperCase();
    const upperTarget = wordleGame.word.toUpperCase();
    const statuses = evaluateGuess(upperGuess, upperTarget);
    const newGuesses = [...wordleGuesses, upperGuess];
    const newStatuses = [...wordleStatuses, statuses];
    const solved = upperGuess === upperTarget;
    const finished = solved || newGuesses.length >= 6;

    set({
      wordleGuesses: newGuesses,
      wordleStatuses: newStatuses,
      wordleSolved: solved,
      wordleFinished: finished,
      wordleCurrentAttempt: wordleCurrentAttempt + 1,
    });
  },

  fetchQuiz: async () => {
    set({ loadingQuiz: true });
    try {
      const questions = await fetchQuizForToday();
      set({
        quizQuestions: questions,
        quizCurrentIndex: 0,
        quizAnswers: {},
        quizScore: 0,
        quizFinished: false,
        loadingQuiz: false,
      });
    } catch {
      set({ loadingQuiz: false });
    }
  },

  answerQuiz: (questionId, answer) => {
    const { quizQuestions, quizAnswers, quizScore } = get();
    const question = quizQuestions.find((q) => q.id === questionId);
    if (!question || quizAnswers[questionId]) return;

    const isCorrect = answer === question.correct;
    set({
      quizAnswers: { ...quizAnswers, [questionId]: answer },
      quizScore: isCorrect ? quizScore + 10 : quizScore,
    });
  },

  nextQuizQuestion: () => {
    const { quizCurrentIndex, quizQuestions } = get();
    const next = quizCurrentIndex + 1;
    if (next >= quizQuestions.length) {
      set({ quizFinished: true });
    } else {
      set({ quizCurrentIndex: next });
    }
  },

  fetchPredictions: async () => {
    set({ loadingPredictions: true });
    try {
      const data = await fetchActivePredictions();
      set({ predictions: data, loadingPredictions: false });
    } catch {
      set({ loadingPredictions: false });
    }
  },

  submitPredictionAnswer: (predictionId, answer) => {
    set((state) => ({
      userPredictions: { ...state.userPredictions, [predictionId]: answer },
    }));
  },
}));
