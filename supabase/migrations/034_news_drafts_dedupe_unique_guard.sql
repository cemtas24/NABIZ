-- Enforce draft-level de-duplication by normalized source_url or title.

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS source_url TEXT;

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS source_url_norm TEXT,
  ADD COLUMN IF NOT EXISTS title_norm TEXT;

CREATE OR REPLACE FUNCTION public.news_drafts_fill_norms()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parsed_title text;
BEGIN
  parsed_title := nullif(trim(regexp_replace(coalesce(NEW.raw_input, ''), '^\[[^\]]+\]\s*', '')), '');
  IF parsed_title IS NOT NULL THEN
    parsed_title := split_part(parsed_title, E'\n', 1);
  END IF;

  NEW.source_url_norm := nullif(lower(trim(coalesce(NEW.source_url, ''))), '');
  NEW.title_norm := nullif(lower(trim(coalesce(NEW.editorial_title, parsed_title, ''))), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_news_drafts_fill_norms ON public.news_drafts;
CREATE TRIGGER trg_news_drafts_fill_norms
BEFORE INSERT OR UPDATE ON public.news_drafts
FOR EACH ROW
EXECUTE PROCEDURE public.news_drafts_fill_norms();

UPDATE public.news_drafts
SET
  source_url_norm = nullif(lower(trim(coalesce(source_url, ''))), ''),
  title_norm = nullif(
    lower(
      trim(
        coalesce(
          editorial_title,
          split_part(trim(regexp_replace(coalesce(raw_input, ''), '^\[[^\]]+\]\s*', '')), E'\n', 1),
          ''
        )
      )
    ),
    ''
  );

-- Keep newest record within duplicate source_url groups.
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY source_url_norm
      ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.news_drafts
  WHERE source_url_norm IS NOT NULL
)
DELETE FROM public.news_drafts d
USING ranked r
WHERE d.id = r.id
  AND r.rn > 1;

-- Keep newest record within duplicate title groups where URL is missing.
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY title_norm
      ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.news_drafts
  WHERE source_url_norm IS NULL
    AND title_norm IS NOT NULL
)
DELETE FROM public.news_drafts d
USING ranked r
WHERE d.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_unique_source_url_norm
  ON public.news_drafts (source_url_norm)
  WHERE source_url_norm IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_unique_title_norm_when_url_missing
  ON public.news_drafts (title_norm)
  WHERE source_url_norm IS NULL AND title_norm IS NOT NULL;
