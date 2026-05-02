import { q, rpc } from './client';

export interface StockGame {
  id: string;
  symbol: string;
  display_name: string;
  ref_price: number;
  close_price: number | null;
  result: 'up' | 'down' | null;
  date: string;
  closes_at: string | null;
}

export interface StockAnswer {
  id: string;
  game_id: string;
  user_id: string;
  prediction: 'up' | 'down';
  is_correct: boolean | null;
  points_earned: number;
  created_at: string;
}

export async function fetchTodayStockGames(): Promise<StockGame[]> {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await q
      .from('stock_games')
      .select('*')
      .eq('date', today)
      .order('symbol');
    if (error) throw error;
    return (data ?? []) as StockGame[];
  } catch {
    return [];
  }
}

export async function fetchUserStockAnswersToday(userId: string): Promise<StockAnswer[]> {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await q
      .from('stock_answers')
      .select('*, stock_games!inner(date)')
      .eq('user_id', userId)
      .eq('stock_games.date', today);
    if (error) throw error;
    return (data ?? []) as StockAnswer[];
  } catch {
    return [];
  }
}

export async function submitStockPrediction(
  gameId: string,
  userId: string,
  prediction: 'up' | 'down',
): Promise<void> {
  try {
    const { error } = await q.from('stock_answers').insert({
      game_id: gameId,
      user_id: userId,
      prediction,
    });
    if (error) throw error;
    await rpc('add_user_points', { p_user_id: userId, p_action: 'borsa', p_points: 5 });
  } catch (e) {
    throw e;
  }
}
