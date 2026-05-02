-- Schema seal (idempotent): news_drafts sütunları scraper + merge_news_draft_row + panel ile hizalı.
-- Uzak projede 029 vb. atlanmışsa PGRST204 (raw_content eksik) hatasını kalıcı onarır.

ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS raw_content TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS editorial_content TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS source_label TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS raw_image_url TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS social_media_url TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS image_alternatives_json JSONB;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS app_summary TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS social_headline TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS source_url_norm TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS title_norm TEXT;

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS auto_publish_eligible BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS scraper_confidence REAL NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.news_drafts.raw_content IS
  'Kaynak makalenin düz metin gövdesi; scraper ve Night Watchman için zorunlu.';

UPDATE public.news_drafts
SET published_at = coalesce(published_at, created_at, now())
WHERE published_at IS NULL;
