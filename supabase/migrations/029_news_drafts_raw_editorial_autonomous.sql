-- Autonomous drafts: raw wire vs editorial AI output; awaiting_edit when AI fails.
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS raw_content TEXT;
ALTER TABLE public.news_drafts ADD COLUMN IF NOT EXISTS editorial_content TEXT;

COMMENT ON COLUMN public.news_drafts.raw_content IS 'Kaynak makalenin düz metin gövdesi (orijinal).';
COMMENT ON COLUMN public.news_drafts.editorial_content IS 'AI ile üretilen elit özet / editoryal metin (ör. 2 cümle).';

ALTER TABLE public.news_drafts DROP CONSTRAINT IF EXISTS news_drafts_status_check;
ALTER TABLE public.news_drafts
  ADD CONSTRAINT news_drafts_status_check
  CHECK (status IN ('pending', 'draft', 'ready', 'published', 'awaiting_edit'));
