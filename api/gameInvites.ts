import { q, logApiError } from './client';

const SOURCE = 'gameInvites';

export type SendGameInviteInput = {
  gameId: string;
  fromUserId: string;
  toUserId: string;
};

export async function sendGameInvite(input: SendGameInviteInput): Promise<void> {
  try {
    const { error } = await q.from('game_invites').insert({
      game_id: input.gameId,
      from_user_id: input.fromUserId,
      to_user_id: input.toUserId,
      status: 'pending',
    });
    if (error) throw error;
  } catch (e) {
    logApiError(`${SOURCE}.sendGameInvite`, e);
    throw e;
  }
}
