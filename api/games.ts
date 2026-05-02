import { q, logApiError, rpc } from './client';
import type { WordleGame, QuizQuestion, Prediction } from '../types';
import { fetchPublishedQuestions } from './aiQuestions';

const SOURCE = 'games';

export async function fetchWordleForToday(): Promise<WordleGame> {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await q.from('wordle_games').select('*').eq('date', today).single();
    if (error) throw error;
    return data as WordleGame;
  } catch (e) {
    logApiError(`${SOURCE}.fetchWordleForToday`, e);
    throw e;
  }
}

export async function saveWordleResult(
  userId: string,
  date: string,
  attempts: number,
  solved: boolean,
): Promise<void> {
  try {
    const { error } = await q.from('wordle_results').upsert({ user_id: userId, date, attempts, solved });
    if (error) throw error;
    if (solved) {
      const points = Math.max(10, 20 - (attempts - 1) * 2);
      await rpc('add_user_points', { p_user_id: userId, p_action: 'wordle', p_points: points });
    }
  } catch (e) {
    logApiError(`${SOURCE}.saveWordleResult`, e);
    throw e;
  }
}

// Merges manual quiz_questions + published_questions (AI-generated) for today
export async function fetchQuizForToday(): Promise<QuizQuestion[]> {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [manual, published] = await Promise.all([
      q
        .from('quiz_questions')
        .select('*')
        .eq('date', today)
        .order('order_num', { ascending: true })
        .then(({ data }) => (data ?? []) as QuizQuestion[]),
      fetchPublishedQuestions(today),
    ]);

    // Manual takes precedence; if manual questions exist, use them exclusively
    // Otherwise fall back to AI-published questions
    const combined = manual.length > 0 ? manual : published;
    return combined.slice(0, 5);
  } catch (e) {
    logApiError(`${SOURCE}.fetchQuizForToday`, e);
    throw e;
  }
}

export async function submitQuizAnswer(
  userId: string,
  questionId: string,
  answer: string,
  isCorrect: boolean,
  date: string,
): Promise<void> {
  try {
    const { error } = await q.from('quiz_answers').insert({
      user_id: userId,
      question_id: questionId,
      answer,
      is_correct: isCorrect,
      date,
    });
    if (error) throw error;
    if (isCorrect) {
      await rpc('add_user_points', { p_user_id: userId, p_action: 'quiz', p_points: 10 });
    }
  } catch (e) {
    logApiError(`${SOURCE}.submitQuizAnswer`, e);
    throw e;
  }
}

export async function fetchActivePredictions(): Promise<Prediction[]> {
  try {
    const { data, error } = await q
      .from('predictions')
      .select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Prediction[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchActivePredictions`, e);
    throw e;
  }
}

export async function submitPredictionAnswer(
  predictionId: string,
  userId: string,
  answer: string,
): Promise<void> {
  try {
    const { error } = await q.from('prediction_answers').insert({
      prediction_id: predictionId,
      user_id: userId,
      answer,
    });
    if (error) throw error;
  } catch (e) {
    logApiError(`${SOURCE}.submitPredictionAnswer`, e);
    throw e;
  }
}
