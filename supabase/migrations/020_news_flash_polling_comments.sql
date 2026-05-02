-- Flash banner + editoryal polling kontrolü + haber yorumu alanları

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS is_breaking BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS show_polling BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.news.is_breaking IS 'Flash/son dakika olarak üst bantta gösterilsin mi';
COMMENT ON COLUMN public.news.show_polling IS 'Taraf seç modülü bu haberde gösterilsin mi';

-- Mevcut news_comments tablosunu Facebook-style isim/metin akışı için genişlet
ALTER TABLE public.news_comments
  ADD COLUMN IF NOT EXISTS user_name TEXT,
  ADD COLUMN IF NOT EXISTS comment_text TEXT;

UPDATE public.news_comments
SET comment_text = COALESCE(comment_text, body)
WHERE comment_text IS NULL;

ALTER TABLE public.news_comments
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.news_comments
  ALTER COLUMN comment_text SET NOT NULL;

COMMENT ON COLUMN public.news_comments.user_name IS 'Kullanıcının yorumda gözükecek profil adı';
COMMENT ON COLUMN public.news_comments.comment_text IS 'Haber altı yorum metni';

CREATE INDEX IF NOT EXISTS idx_news_comments_news_created_desc
  ON public.news_comments(news_id, created_at DESC);

DROP POLICY IF EXISTS "news_comments_public_insert_name" ON public.news_comments;
CREATE POLICY "news_comments_public_insert_name" ON public.news_comments
  FOR INSERT
  WITH CHECK (
    news_id IS NOT NULL
    AND comment_text IS NOT NULL
    AND length(btrim(comment_text)) >= 2
  );
