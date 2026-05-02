import { db, q, logApiError, rpc } from './client';

const SOURCE = 'discussions';

/** Arena yorumu (fikir) için minimum Nabız puanı */
export const COMMENT_MIN_POINTS = 50;

export class NabizPointsGateError extends Error {
  readonly code = 'POINTS_TOO_LOW' as const;

  constructor(
    public readonly currentPoints: number,
    public readonly requiredPoints: number = COMMENT_MIN_POINTS,
  ) {
    super('Fikir belirtmek için Nabız Puanı kazanmalısın.');
    this.name = 'NabizPointsGateError';
  }
}

async function assertCommentMinPoints(userId: string): Promise<void> {
  const { data, error } = await q.from('users').select('total_points').eq('id', userId).single();
  if (error) throw error;
  const pts = Number(data?.total_points ?? 0);
  if (pts < COMMENT_MIN_POINTS) {
    throw new NabizPointsGateError(pts, COMMENT_MIN_POINTS);
  }
}

export interface DiscussionItem {
  id: string;
  title: string;
  body: string;
  category: string;
  creator_id: string;
  duel_left_label: string;
  duel_right_label: string;
  duel_left_votes: number;
  duel_right_votes: number;
  is_locked: boolean;
  created_at: string;
  user_vote?: 'left' | 'right' | null;
  creator?: { username: string | null; city: string | null };
}

export interface DiscussionComment {
  id: string;
  discussion_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  user?: { username: string | null; city: string | null; total_points?: number | null };
}

export interface ContentPoolDraft {
  id: string;
  content_type: 'discussion' | 'comment';
  payload: {
    title?: string | null;
    body: string;
    category?: string | null;
    discussion_id?: string | null;
    parent_id?: string | null;
    duel_left_label?: string | null;
    duel_right_label?: string | null;
  };
  moderation_status: 'pending' | 'approved' | 'rejected';
  moderation_reason: string | null;
  legal_score: number | null;
  status: 'draft' | 'published' | 'rejected';
  created_by: string;
  created_at: string;
}

export async function fetchDiscussions(limit = 30): Promise<DiscussionItem[]> {
  try {
    const { data, error } = await q
      .from('discussions')
      .select('*, creator:users!discussions_creator_id_fkey(username, city)')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as DiscussionItem[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchDiscussions`, e);
    return [];
  }
}

export async function fetchCommentsByDiscussionIds(discussionIds: string[]): Promise<DiscussionComment[]> {
  if (discussionIds.length === 0) return [];
  try {
    const { data, error } = await q
      .from('comments')
      .select('*, user:users!comments_user_id_fkey(username, city, total_points)')
      .in('discussion_id', discussionIds)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as DiscussionComment[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchCommentsByDiscussionIds`, e);
    return [];
  }
}

export async function submitDiscussionDraft(input: {
  userId: string;
  title: string;
  body: string;
  category: string;
  duelLeftLabel: string;
  duelRightLabel: string;
}): Promise<void> {
  const { error } = await db.functions.invoke('legal-shield', {
    body: {
      type: 'discussion',
      user_id: input.userId,
      title: input.title,
      body: input.body,
      category: input.category,
      duel_left_label: input.duelLeftLabel,
      duel_right_label: input.duelRightLabel,
      source: 'user',
    },
  });
  if (error) throw error;
}

export async function submitCommentDraft(input: {
  userId: string;
  discussionId: string;
  body: string;
  parentId?: string | null;
}): Promise<void> {
  await assertCommentMinPoints(input.userId);

  const { error } = await db.functions.invoke('legal-shield', {
    body: {
      type: 'comment',
      user_id: input.userId,
      body: input.body,
      discussion_id: input.discussionId,
      parent_id: input.parentId ?? null,
      source: 'user',
    },
  });
  if (error) throw error;
}

export async function voteDuel(input: {
  discussionId: string;
  userId: string;
  side: 'left' | 'right';
}): Promise<void> {
  try {
    const { error } = await q.from('discussion_duel_votes').insert({
      discussion_id: input.discussionId,
      user_id: input.userId,
      side: input.side,
    });
    if (error) throw error;

    const { data: discussion } = await q
      .from('discussions')
      .select('duel_left_votes, duel_right_votes')
      .eq('id', input.discussionId)
      .single();
    if (discussion) {
      const patch = input.side === 'left'
        ? { duel_left_votes: (discussion.duel_left_votes ?? 0) + 1 }
        : { duel_right_votes: (discussion.duel_right_votes ?? 0) + 1 };
      await q.from('discussions').update(patch).eq('id', input.discussionId);
    }

    await rpc('update_leaderboard_metrics', {
      p_user_id: input.userId,
      p_credit_delta: 3,
      p_duel_delta: 1,
      p_discussion_delta: 0,
      p_comment_delta: 0,
    });
  } catch (e) {
    logApiError(`${SOURCE}.voteDuel`, e);
    throw e;
  }
}

export async function fetchContentPoolDrafts(): Promise<ContentPoolDraft[]> {
  try {
    const { data, error } = await q
      .from('content_pool')
      .select('*')
      .eq('status', 'draft')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as ContentPoolDraft[];
  } catch (e) {
    logApiError(`${SOURCE}.fetchContentPoolDrafts`, e);
    return [];
  }
}

export async function publishContentPoolDraft(draft: ContentPoolDraft): Promise<void> {
  const payload = draft.payload ?? { body: '' };
  if (draft.content_type === 'discussion') {
    const { error } = await q.from('discussions').insert({
      title: payload.title ?? 'Başlıksız Arena',
      body: payload.body,
      category: payload.category ?? 'gundem',
      creator_id: draft.created_by,
      duel_left_label: payload.duel_left_label ?? 'Katılıyorum',
      duel_right_label: payload.duel_right_label ?? 'Katılmıyorum',
      content_pool_id: draft.id,
    });
    if (error) throw error;
    await rpc('update_leaderboard_metrics', {
      p_user_id: draft.created_by,
      p_credit_delta: 8,
      p_duel_delta: 0,
      p_discussion_delta: 1,
      p_comment_delta: 0,
    });
  } else {
    if (!payload.discussion_id) throw new Error('Comment draft missing discussion_id');
    const { error } = await q.from('comments').insert({
      discussion_id: payload.discussion_id,
      user_id: draft.created_by,
      parent_id: payload.parent_id ?? null,
      body: payload.body,
      content_pool_id: draft.id,
    });
    if (error) throw error;
    await rpc('update_leaderboard_metrics', {
      p_user_id: draft.created_by,
      p_credit_delta: 2,
      p_duel_delta: 0,
      p_discussion_delta: 0,
      p_comment_delta: 1,
    });
  }

  const { error: updateErr } = await q
    .from('content_pool')
    .update({ status: 'published', moderation_status: 'approved', published_at: new Date().toISOString() })
    .eq('id', draft.id);
  if (updateErr) throw updateErr;
}

export async function rejectContentPoolDraft(draftId: string): Promise<void> {
  const { error } = await q
    .from('content_pool')
    .update({ status: 'rejected', moderation_status: 'rejected' })
    .eq('id', draftId);
  if (error) throw error;
}

