-- Taslak listesi: yalnızca published_at (NULLS LAST) + id tie-breaker.

CREATE OR REPLACE FUNCTION public.fetch_news_drafts_strict(p_limit integer DEFAULT 300)
RETURNS SETOF public.news_drafts
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news_drafts
  ORDER BY published_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500);
$$;

COMMENT ON FUNCTION public.fetch_news_drafts_strict IS 'Taslak listesi: ORDER BY published_at DESC, id DESC.';
