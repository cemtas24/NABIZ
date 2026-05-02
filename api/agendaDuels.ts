import { db, logApiError } from './client';

const SOURCE = 'agendaDuels';

export type DuelTopic = {
  title: string;
  thesis_left: string;
  thesis_right: string;
  teaser: string;
};

export async function fetchAgendaDuels(context?: string): Promise<DuelTopic[]> {
  try {
    const { data, error } = await db.functions.invoke('agenda-duels', {
      body: { context: context ?? '' },
    });
    if (error) throw error;
    const row = data as { ok?: boolean; duels?: DuelTopic[]; error?: string };
    if (row?.error) throw new Error(row.error);
    return Array.isArray(row?.duels) ? row.duels : [];
  } catch (e) {
    logApiError(`${SOURCE}.fetchAgendaDuels`, e);
    throw e;
  }
}
