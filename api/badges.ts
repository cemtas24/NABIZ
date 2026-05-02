import { db, logApiError } from './client';

const SOURCE = 'badges';

export type BadgeId =
  | 'first_vote'
  | 'quiz_5'
  | 'wordle'
  | 'streak_7'
  | 'streak_30'
  | 'prediction'
  | 'borsa';

export interface BadgeDef {
  id: BadgeId;
  icon: string;
  label: string;
  desc: string;
  color: string;
}

export const ALL_BADGES: BadgeDef[] = [
  { id: 'first_vote',  icon: '◈', label: 'İlk Oy',    desc: 'İlk taraf seçimini yaptın',   color: '#3b82f6' },
  { id: 'quiz_5',      icon: '◆', label: 'Quiz Ustası',desc: '5 quiz sorusunu doğru yanıtladın', color: '#a855f7' },
  { id: 'wordle',      icon: '◉', label: 'Kelimeci',   desc: 'Günlük Wordle\'ı çözdün',     color: '#00c97a' },
  { id: 'streak_7',    icon: '▲', label: '7 Gün',      desc: '7 gün üst üste giriş yaptın', color: '#f0b429' },
  { id: 'streak_30',   icon: '★', label: '30 Gün',     desc: '30 gün streak kazandın',      color: '#ff2d2d' },
  { id: 'prediction',  icon: '◎', label: 'Kahin',      desc: 'Doğru bir tahmin yaptın',     color: '#f97316' },
  { id: 'borsa',       icon: '◇', label: 'Yatırımcı',  desc: 'Borsa tahmininde isabetle',   color: '#06b6d4' },
];

export async function fetchUserBadges(userId: string): Promise<BadgeId[]> {
  try {
    const { data, error } = await (db as any).rpc('get_user_badges', {
      p_user_id: userId,
    });
    if (error) throw error;
    return (data ?? []) as BadgeId[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchUserBadges`, e);
    return [];
  }
}
