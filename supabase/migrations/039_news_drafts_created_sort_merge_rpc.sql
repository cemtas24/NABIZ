-- Taslak listesi: zaman akışı created_at DESC.
-- Atomic yayın: taslağın social_media_url ile social_media_contents.news_id bağlantısı.
-- Scraper: kaynak URL çakışmasında INSERT yerine güncelleme (upsert).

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

COMMENT ON FUNCTION public.fetch_news_drafts_strict IS 'Taslak listesi: ORDER BY created_at DESC, id DESC.';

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
  v_social text;
BEGIN
  IF p_draft_id IS NULL THEN
    RAISE EXCEPTION 'draft id required';
  END IF;

  SELECT nullif(trim(coalesce(social_media_url, '')), '')
  INTO v_social
  FROM public.news_drafts
  WHERE id = p_draft_id;

  INSERT INTO public.news (
    title,
    summary,
    content,
    category,
    image_url,
    is_breaking,
    show_polling,
    published_at,
    source_url
  )
  VALUES (
    p_title,
    p_summary,
    p_content,
    coalesce(nullif(trim(p_category), ''), 'gundem'),
    nullif(trim(coalesce(p_image_url, '')), ''),
    coalesce(p_is_breaking, false),
    coalesce(p_show_polling, true),
    coalesce(p_published_at, now()),
    nullif(trim(coalesce(p_source_url, '')), '')
  )
  RETURNING id INTO v_news_id;

  DELETE FROM public.news_drafts WHERE id = p_draft_id;

  IF v_social IS NOT NULL THEN
    UPDATE public.social_media_contents
    SET news_id = v_news_id
    WHERE image_url = v_social;
  END IF;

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

CREATE OR REPLACE FUNCTION public.merge_news_draft_row(p jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  j jsonb := coalesce(p, '{}'::jsonb);
BEGIN
  IF nullif(trim(j->>'source_url'), '') IS NULL THEN
    RAISE EXCEPTION 'merge_news_draft_row: source_url required';
  END IF;

  INSERT INTO public.news_drafts (
    raw_input,
    raw_content,
    published_at,
    source_label,
    source_url,
    raw_image_url,
    category,
    created_by,
    image_url,
    editorial_title,
    editorial_summary,
    editorial_body,
    editorial_content,
    social_media_url,
    image_alternatives_json,
    status
  )
  VALUES (
    coalesce(nullif(j->>'raw_input', ''), ''),
    nullif(j->>'raw_content', ''),
    coalesce((j->>'published_at')::timestamptz, now()),
    nullif(j->>'source_label', ''),
    nullif(trim(j->>'source_url'), ''),
    nullif(j->>'raw_image_url', ''),
    coalesce(nullif(trim(j->>'category'), ''), 'gundem'),
    (j->>'created_by')::uuid,
    nullif(j->>'image_url', ''),
    nullif(j->>'editorial_title', ''),
    nullif(j->>'editorial_summary', ''),
    nullif(j->>'editorial_body', ''),
    nullif(j->>'editorial_content', ''),
    nullif(j->>'social_media_url', ''),
    CASE
      WHEN j ? 'image_alternatives_json'
        AND jsonb_typeof(j->'image_alternatives_json') IN ('array', 'object')
      THEN j->'image_alternatives_json'
      ELSE NULL
    END,
    coalesce(nullif(trim(j->>'status'), ''), 'awaiting_edit')
  )
  ON CONFLICT ((lower(trim(source_url))))
  WHERE (nullif(trim(source_url), '') IS NOT NULL)
  DO UPDATE SET
    raw_input = EXCLUDED.raw_input,
    raw_content = EXCLUDED.raw_content,
    published_at = EXCLUDED.published_at,
    source_label = EXCLUDED.source_label,
    raw_image_url = EXCLUDED.raw_image_url,
    category = EXCLUDED.category,
    image_url = EXCLUDED.image_url,
    editorial_title = EXCLUDED.editorial_title,
    editorial_summary = EXCLUDED.editorial_summary,
    editorial_body = EXCLUDED.editorial_body,
    editorial_content = EXCLUDED.editorial_content,
    social_media_url = EXCLUDED.social_media_url,
    image_alternatives_json = EXCLUDED.image_alternatives_json,
    status = EXCLUDED.status
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_news_draft_row(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO postgres;
