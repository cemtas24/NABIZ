-- Draft sorting repair: primary timeline by source publish time, then DB insertion time.

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE public.news_drafts
SET published_at = created_at
WHERE published_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_news_drafts_published_created_desc
  ON public.news_drafts (published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST);

CREATE OR REPLACE FUNCTION public.fetch_news_drafts_strict(p_limit integer DEFAULT 300)
RETURNS SETOF public.news_drafts
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news_drafts
  ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500);
$$;

COMMENT ON FUNCTION public.fetch_news_drafts_strict IS 'Taslak listesi: ORDER BY published_at DESC, created_at DESC, id DESC.';
