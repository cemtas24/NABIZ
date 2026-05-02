import { db, logApiError } from './client';

const SOURCE = 'reports';

export async function submitContentReport(input: {
  reporterId: string;
  targetType: 'discussion' | 'comment' | 'question_comment';
  targetId: string;
  discussionId: string | null;
  contentSnapshot: string;
  userNote?: string;
}): Promise<{ report_id: string; gemini_analysis: string; suggested_category?: string }> {
  try {
    const { data, error } = await db.functions.invoke('content-report', {
      body: {
        reporter_id: input.reporterId,
        target_type: input.targetType,
        target_id: input.targetId,
        discussion_id: input.discussionId,
        content_snapshot: input.contentSnapshot,
        user_note: input.userNote?.trim() || null,
      },
    });
    if (error) throw error;
    const row = data as { ok?: boolean; error?: string; report_id?: string; gemini_analysis?: string; suggested_category?: string };
    if (row?.error) throw new Error(row.error);
    if (!row?.report_id) throw new Error('İhbar yanıtı geçersiz.');
    return {
      report_id: row.report_id,
      gemini_analysis: String(row.gemini_analysis ?? ''),
      suggested_category: row.suggested_category,
    };
  } catch (e) {
    logApiError(`${SOURCE}.submitContentReport`, e);
    throw e;
  }
}
