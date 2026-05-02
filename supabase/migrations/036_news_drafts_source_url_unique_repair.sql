-- Final guard: enforce source_url-level uniqueness for incoming scraper drafts.

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS source_url TEXT;

WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY lower(trim(source_url))
      ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.news_drafts
  WHERE nullif(trim(source_url), '') IS NOT NULL
)
DELETE FROM public.news_drafts d
USING ranked r
WHERE d.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_source_url_unique_live
  ON public.news_drafts ((lower(trim(source_url))))
  WHERE nullif(trim(source_url), '') IS NOT NULL;
