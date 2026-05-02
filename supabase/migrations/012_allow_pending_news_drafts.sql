-- Allow scraper workflow states: pending -> draft -> ready -> published
ALTER TABLE news_drafts
  DROP CONSTRAINT IF EXISTS news_drafts_status_check;

ALTER TABLE news_drafts
  ADD CONSTRAINT news_drafts_status_check
  CHECK (status IN ('pending', 'draft', 'ready', 'published'));
