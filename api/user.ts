import { q, db, logApiError, rpc } from './client';
import type { User, LeaderboardEntry } from '../types';

const SOURCE = 'user';

export async function fetchUserById(id: string): Promise<User | null> {
  try {
    const { data, error } = await q.from('users').select('*').eq('id', id).single();
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data as User;
  } catch (e) {
    logApiError(`${SOURCE}.fetchUserById`, e);
    throw e;
  }
}

export async function updateUserProfile(
  id: string,
  updates: Partial<Pick<User, 'username' | 'avatar_url' | 'city' | 'age_group'>>,
): Promise<void> {
  try {
    const { error } = await q.from('users').update(updates).eq('id', id);
    if (error) throw error;
  } catch (e) {
    logApiError(`${SOURCE}.updateUserProfile`, e);
    throw e;
  }
}

export async function fetchLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  try {
    const { data, error } = await q
      .from('users')
      .select('id, username, avatar_url, total_points, city, streak')
      .order('total_points', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as LeaderboardEntry[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchLeaderboard`, e);
    throw e;
  }
}

export interface SectorLeaderEntry {
  id: string;
  username: string | null;
  city: string | null;
  avatar_url: string | null;
  total_sector_points: number;
}

export async function fetchSectorLeaderboard(
  action: string,
  limit = 20,
): Promise<SectorLeaderEntry[]> {
  try {
    const { data, error } = await (db as any).rpc('get_sector_leaderboard', {
      p_action: action,
      p_limit: limit,
    });
    if (error) throw error;
    return (data ?? []) as SectorLeaderEntry[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchSectorLeaderboard`, e);
    return [];
  }
}

export async function fetchUserFriends(userId: string) {
  try {
    const { data, error } = await q
      .from('contacts')
      .select('friend_id, users!contacts_friend_id_fkey(id, username, avatar_url, total_points, city)')
      .eq('user_id', userId);
    if (error) throw error;
    return data ?? [];
  } catch (e) {
    logApiError(`${SOURCE}.fetchUserFriends`, e);
    throw e;
  }
}

export async function recordDailyLogin(userId: string): Promise<void> {
  try {
    await rpc('add_user_points', { p_user_id: userId, p_action: 'daily_login', p_points: 5 });
    await q.from('users').update({ last_active: new Date().toISOString() }).eq('id', userId);
  } catch (e) {
    logApiError(`${SOURCE}.recordDailyLogin`, e);
    // non-blocking
  }
}

export async function addUserPoints(userId: string, action: string, points: number): Promise<void> {
  try {
    await rpc('add_user_points', { p_user_id: userId, p_action: action, p_points: points });
  } catch (e) {
    logApiError(`${SOURCE}.addUserPoints`, e);
    throw e;
  }
}
