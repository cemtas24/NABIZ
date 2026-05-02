-- Nabız Elite: sıralama veritabanında mühürlenir (created_at DESC, id DESC).
-- PostgREST: .rpc('fetch_news_feed_strict', ...) ile mobil / API tarafı aynı sırayı garanti eder.

CREATE INDEX IF NOT EXISTS idx_news_created_at_id_desc
  ON public.news (created_at DESC NULLS LAST, id DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_news_drafts_created_at_id_desc
  ON public.news_drafts (created_at DESC NULLS LAST, id DESC NULLS LAST);

CREATE OR REPLACE FUNCTION public.fetch_news_feed_strict(p_limit integer DEFAULT 200, p_category text DEFAULT NULL)
RETURNS SETOF public.news
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news
  WHERE (p_category IS NULL OR trim(both from p_category) = '' OR category = p_category)
  ORDER BY created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 5000);
$$;

CREATE OR REPLACE FUNCTION public.fetch_news_breaking_strict(p_limit integer DEFAULT 8)
RETURNS SETOF public.news
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news
  WHERE is_breaking IS TRUE
  ORDER BY created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 5), 1), 50);
$$;

CREATE OR REPLACE FUNCTION public.fetch_news_trending_strict(p_limit integer DEFAULT 20)
RETURNS SETOF public.news
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news
  ORDER BY reader_count DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 200);
$$;

CREATE OR REPLACE FUNCTION public.fetch_news_drafts_strict(p_limit integer DEFAULT 300)
RETURNS SETOF public.news_drafts
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT *
  FROM public.news_drafts
  ORDER BY created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500);
$$;

GRANT EXECUTE ON FUNCTION public.fetch_news_feed_strict(integer, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fetch_news_breaking_strict(integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fetch_news_trending_strict(integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fetch_news_drafts_strict(integer) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.fetch_news_feed_strict IS 'Haber akışı: ORDER BY created_at DESC, id DESC (milisaniye deterministik).';
COMMENT ON FUNCTION public.fetch_news_drafts_strict IS 'Taslak listesi: ORDER BY created_at DESC, id DESC.';
