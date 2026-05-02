-- Store scraper/AI alternative images for editor one-click selection.

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS image_alternatives_json jsonb;
