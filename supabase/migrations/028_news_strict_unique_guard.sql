-- Strict duplicate guard for published news.
-- Enforces DB-level uniqueness on normalized title and normalized source_url.

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS source_url TEXT;

-- Keep newest record for duplicate source_url groups.
WITH dupe_source AS (
  SELECT id
  FROM (
    SELECT
      n.id,
      row_number() OVER (
        PARTITION BY lower(trim(both from n.source_url))
        ORDER BY n.published_at DESC NULLS LAST, n.created_at DESC NULLS LAST, n.id DESC
      ) AS rn
    FROM public.news n
    WHERE n.source_url IS NOT NULL AND length(trim(both from n.source_url)) > 0
  ) x
  WHERE x.rn > 1
)
DELETE FROM public.news n
USING dupe_source d
WHERE n.id = d.id;

-- Keep newest record for duplicate title groups.
WITH dupe_title AS (
  SELECT id
  FROM (
    SELECT
      n.id,
      row_number() OVER (
        PARTITION BY lower(trim(both from n.title))
        ORDER BY n.published_at DESC NULLS LAST, n.created_at DESC NULLS LAST, n.id DESC
      ) AS rn
    FROM public.news n
    WHERE n.title IS NOT NULL AND length(trim(both from n.title)) > 0
  ) x
  WHERE x.rn > 1
)
DELETE FROM public.news n
USING dupe_title d
WHERE n.id = d.id;

CREATE UNIQUE INDEX IF NOT EXISTS news_unique_title_normalized
  ON public.news (lower(trim(both from title)));

CREATE UNIQUE INDEX IF NOT EXISTS news_unique_source_url_normalized
  ON public.news (lower(trim(both from source_url)))
  WHERE source_url IS NOT NULL AND length(trim(both from source_url)) > 0;
