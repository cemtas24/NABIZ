import { q, logApiError, rpc } from './client';
import type { PulseQuestion, PulseResults, PulseOption } from '../types';

const SOURCE = 'pulse';

type QuestionRow = {
  id: string;
  text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  category: string;
  type: string;
  is_active: boolean;
  count_a: number;
  count_b: number;
  count_c: number;
  created_at: string;
};

function mapQuestionRow(row: QuestionRow): PulseQuestion {
  return {
    id: row.id,
    question: row.text,
    option_a: row.option_a,
    option_b: row.option_b,
    option_c: row.option_c?.trim() ? row.option_c : null,
    category: row.category,
    app: row.type === 'arena' ? 'arena' : 'nabiz',
    active: row.is_active,
    count_a: Number(row.count_a ?? 0),
    count_b: Number(row.count_b ?? 0),
    count_c: Number(row.count_c ?? 0),
    expires_at: null,
    created_at: row.created_at,
  };
}

export async function fetchPulseQuestions(type: 'nabiz' | 'arena' = 'nabiz'): Promise<PulseQuestion[]> {
  try {
    const { data, error } = await q
      .from('questions')
      .select(
        'id, text, option_a, option_b, option_c, category, type, is_active, count_a, count_b, count_c, created_at',
      )
      .eq('is_active', true)
      .eq('type', type)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as QuestionRow[]).map(mapQuestionRow);
  } catch (e) {
    logApiError(`${SOURCE}.fetchPulseQuestions`, e);
    throw e;
  }
}

export async function fetchPulseResults(questionId: string): Promise<PulseResults> {
  try {
    const { data, error } = await q
      .from('pulse_answers')
      .select('answer, city, age_group')
      .eq('question_id', questionId);
    if (error) throw error;

    const rows = (data ?? []) as { answer: string; city: string | null; age_group: string | null }[];

    const results: PulseResults = {
      total: rows.length,
      a: 0,
      b: 0,
      c: 0,
      by_city: {},
      by_age: {},
    };

    for (const row of rows) {
      const ans = row.answer as 'a' | 'b' | 'c';
      results[ans]++;

      if (row.city) {
        if (!results.by_city![row.city]) results.by_city![row.city] = { a: 0, b: 0, c: 0 };
        results.by_city![row.city][ans]++;
      }

      if (row.age_group) {
        if (!results.by_age![row.age_group]) results.by_age![row.age_group] = { a: 0, b: 0, c: 0 };
        results.by_age![row.age_group][ans]++;
      }
    }

    return results;
  } catch (e) {
    logApiError(`${SOURCE}.fetchPulseResults`, e);
    return { total: 0, a: 0, b: 0, c: 0 };
  }
}

export async function answerPulse(
  questionId: string,
  userId: string,
  answer: PulseOption,
  city: string | null,
  ageGroup: string | null,
): Promise<void> {
  try {
    const { data: qrow, error: qerr } = await q
      .from('questions')
      .select('type')
      .eq('id', questionId)
      .maybeSingle();
    if (qerr) throw qerr;
    const t = (qrow as { type?: string } | null)?.type;
    if (t === 'arena' && answer === 'c') {
      throw new Error('Arena sorularında yalnızca A veya B seçilebilir');
    }
    const { error } = await q.from('pulse_answers').insert({
      question_id: questionId,
      user_id: userId,
      answer,
      city,
      age_group: ageGroup,
    });
    if (error) throw error;
    await rpc('add_user_points', { p_user_id: userId, p_action: 'pulse', p_points: 2 });
  } catch (e) {
    logApiError(`${SOURCE}.answerPulse`, e);
    throw e;
  }
}
