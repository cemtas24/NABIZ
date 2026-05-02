-- Atomic publish: insert into news + delete draft in one transaction.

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
BEGIN
  IF p_draft_id IS NULL THEN
    RAISE EXCEPTION 'draft id required';
  END IF;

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

  news_id := v_news_id;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_news_from_draft_atomic(
  uuid, text, text, text, text, text, boolean, boolean, timestamptz, text
) FROM PUBLIC;
