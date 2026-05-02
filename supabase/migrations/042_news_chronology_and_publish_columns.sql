-- Nabız Elite: haber satırına app_summary + social_headline; akış/taslak sırası published_at öncelikli.
-- 039'un created_at-only taslak sırasını ve 030'un created_at-only feed sırasını düzeltir.

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS app_summary TEXT,
  ADD COLUMN IF NOT EXISTS social_headline TEXT;

COMMENT ON COLUMN public.news.app_summary IS 'App: başlık altı pırlanta özet (panel AI / yayın).';
COMMENT ON COLUMN public.news.social_headline IS 'Sosyal şablon manşeti; yayınla birlikte news satırına kopyalanır.';

CREATE INDEX IF NOT EXISTS idx_news_published_created_id_desc
  ON public.news (published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST);

-- Mobil / PostgREST haber akışı: gerçek yayın zamanı önce (kaynak tarihi), sonra DB zamanı.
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
  ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 5000);
$$;

COMMENT ON FUNCTION public.fetch_news_feed_strict IS 'Haber akışı: ORDER BY published_at DESC, created_at DESC, id DESC.';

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
  ORDER BY published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 5), 1), 50);
$$;

COMMENT ON FUNCTION public.fetch_news_breaking_strict IS 'Son dakika: published_at öncelikli sıra.';

-- Panel taslak listesi (fetch_news_drafts_strict): kaynak published_at, sonra created_at.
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

-- Atomik yayın: news satırına pırlanta alanları da yazılır (App + sosyal).
CREATE OR REPLACE FUNCTION public.publish_news_from_draft_atomic(
  p_draft_id uuid,
  p_title text,
  p_summary text,
  p_content text,
  p_category text,
  p_image_url text,
  p_is_breaking boolean,
  p_show_polling boolean,
  p_published_at timestamptz,
  p_source_url text
)
RETURNS TABLE(news_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_news_id uuid;
  v_social_img text;
  d RECORD;
  v_app_sum text;
  v_soc_title text;
  v_soc_sum text;
  v_img text;
  v_src text;
  v_cat text;
  v_upd int;
  v_row_app text;
  v_row_soc text;
BEGIN
  IF p_draft_id IS NULL THEN
    RAISE EXCEPTION 'draft id required';
  END IF;

  SELECT * INTO d FROM public.news_drafts WHERE id = p_draft_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'draft not found';
  END IF;

  v_social_img := nullif(trim(coalesce(d.social_media_url, '')), '');

  v_app_sum := coalesce(
    nullif(trim(p_summary), ''),
    nullif(trim(d.app_summary), ''),
    nullif(trim(d.editorial_summary), ''),
    left(nullif(trim(p_content), ''), 400)
  );
  IF v_app_sum IS NULL OR v_app_sum = '' THEN
    v_app_sum := left(coalesce(nullif(trim(p_content), ''), 'Haber'), 400);
  END IF;

  v_soc_title := coalesce(
    nullif(trim(d.social_headline), ''),
    nullif(trim(p_title), ''),
    nullif(trim(d.editorial_title), ''),
    'Nabız'
  );

  v_soc_sum := coalesce(
    nullif(trim(d.app_summary), ''),
    nullif(trim(p_summary), ''),
    nullif(trim(d.editorial_summary), ''),
    left(nullif(trim(p_content), ''), 600)
  );
  IF v_soc_sum IS NULL OR v_soc_sum = '' THEN
    v_soc_sum := left(coalesce(nullif(trim(p_content), ''), 'Özet'), 600);
  END IF;

  v_img := nullif(trim(coalesce(p_image_url, d.image_url, '')), '');
  v_src := nullif(trim(coalesce(p_source_url, d.source_url, '')), '');
  v_cat := coalesce(nullif(trim(p_category), ''), nullif(trim(d.category), ''), 'gundem');

  v_row_app := coalesce(nullif(trim(d.app_summary), ''), v_app_sum);
  v_row_soc := coalesce(nullif(trim(d.social_headline), ''), v_soc_title);

  INSERT INTO public.news (
    title,
    summary,
    content,
    category,
    image_url,
    is_breaking,
    show_polling,
    published_at,
    source_url,
    app_summary,
    social_headline
  )
  VALUES (
    coalesce(nullif(trim(p_title), ''), v_soc_title),
    v_app_sum,
    p_content,
    v_cat,
    v_img,
    coalesce(p_is_breaking, false),
    coalesce(p_show_polling, true),
    coalesce(p_published_at, now()),
    v_src,
    v_row_app,
    v_row_soc
  )
  RETURNING id INTO v_news_id;

  UPDATE public.social_media_contents smc
  SET
    news_id = v_news_id,
    draft_id = NULL,
    title = coalesce(v_soc_title, smc.title),
    summary = left(coalesce(v_soc_sum, smc.summary), 2000),
    image_url = coalesce(v_img, smc.image_url),
    source_url = coalesce(v_src, smc.source_url)
  WHERE smc.draft_id = p_draft_id;
  GET DIAGNOSTICS v_upd = ROW_COUNT;

  IF v_upd = 0 THEN
    INSERT INTO public.social_media_contents (
      news_id,
      draft_id,
      source_url,
      title,
      summary,
      image_url,
      platform_targets
    )
    VALUES (
      v_news_id,
      NULL,
      v_src,
      v_soc_title,
      left(v_soc_sum, 2000),
      v_img,
      ARRAY['x', 'instagram', 'tiktok']::text[]
    );
  END IF;

  IF v_social_img IS NOT NULL THEN
    UPDATE public.social_media_contents
    SET news_id = v_news_id,
        draft_id = NULL
    WHERE image_url = v_social_img;
  END IF;

  DELETE FROM public.news_drafts WHERE id = p_draft_id;

  news_id := v_news_id;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_news_from_draft_atomic(
  uuid, text, text, text, text, text, boolean, boolean, timestamptz, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_news_from_draft_atomic(
  uuid, text, text, text, text, text, boolean, boolean, timestamptz, text
) TO service_role;
