import type { VercelRequest, VercelResponse } from '@vercel/node';
import { publishNewsDirect, type PublishNewsInput } from './publish-news-logic';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const body = (req.body ?? {}) as Partial<PublishNewsInput>;

  const draftId = typeof body.draftId === 'string' ? body.draftId : '';
  const news = body.news;
  if (!draftId || !news || typeof news.title !== 'string' || typeof news.content !== 'string') {
    return res.status(400).json({ error: 'draftId ve news (title, content) gerekli.' });
  }

  const result = await publishNewsDirect(
    jwt,
    {
      supabaseUrl: (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
      serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
    },
    {
      draftId,
      publishedNewsId: body.publishedNewsId ?? null,
      refreshToken: typeof (body as { refreshToken?: unknown }).refreshToken === 'string'
        ? (body as { refreshToken?: string }).refreshToken
        : null,
      news: {
        title: news.title,
        summary: typeof news.summary === 'string' || news.summary === null ? news.summary : null,
        content: news.content,
        category: String(news.category ?? 'gundem'),
        image_url: typeof news.image_url === 'string' || news.image_url === null ? news.image_url : null,
        is_breaking: Boolean(news.is_breaking),
        show_polling: news.show_polling !== false,
        published_at: typeof news.published_at === 'string' ? news.published_at : new Date().toISOString(),
        source_url: typeof news.source_url === 'string' ? news.source_url : news.source_url === null ? null : undefined,
        app_summary:
          typeof (news as { app_summary?: unknown }).app_summary === 'string' ||
          (news as { app_summary?: unknown }).app_summary === null
            ? ((news as { app_summary?: string | null }).app_summary ?? null)
            : undefined,
        social_headline:
          typeof (news as { social_headline?: unknown }).social_headline === 'string' ||
          (news as { social_headline?: unknown }).social_headline === null
            ? ((news as { social_headline?: string | null }).social_headline ?? null)
            : undefined,
      },
    },
  );

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).json({
    ok: true,
    newsId: result.newsId,
    draftLinked: result.draftLinked,
  });
}
