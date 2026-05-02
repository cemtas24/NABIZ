import { q, db, logApiError } from './client';
import type { QuizQuestion } from '../types';

const SOURCE = 'aiQuestions';

export interface PublishedQuestion {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct: 'a' | 'b' | 'c' | 'd';
  category: string;
  date: string;
  order_num: number;
  source: 'manual' | 'ai';
}

export async function fetchPublishedQuestions(date: string): Promise<QuizQuestion[]> {
  try {
    const { data, error } = await q
      .from('published_questions')
      .select('*')
      .eq('date', date)
      .order('order_num', { ascending: true });
    if (error) throw error;
    return (data ?? []) as QuizQuestion[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchPublishedQuestions`, e);
    return [];
  }
}

export async function triggerQuestionGeneration(): Promise<{ inserted: number }> {
  try {
    const { data, error } = await db.functions.invoke('generate-questions', { body: {} });
    if (error) throw error;
    return data as { inserted: number };
  } catch (e) {
    logApiError(`${SOURCE}.triggerQuestionGeneration`, e);
    throw e;
  }
}
