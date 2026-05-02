-- Haber merkezi: kaynak şeffaflığı + ham görsel (scraper / panel)
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS source_label TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS raw_image_url TEXT;

COMMENT ON COLUMN public.news_drafts.source_label IS 'Kaynak yayın adı (ör. RSS kaynağı)';
COMMENT ON COLUMN public.news_drafts.source_url IS 'Orijinal makale URL';
COMMENT ON COLUMN public.news_drafts.raw_image_url IS 'Kaynaktan çekilen ham görsel URL';
