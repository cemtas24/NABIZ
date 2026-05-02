-- Night Watchman + scraper telemetri: taslakta otonom yayın uygunluğu ve güven skoru.
-- merge_news_draft_row bu alanları kabul eder (scraper JSON).

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS auto_publish_eligible boolean NOT NULL DEFAULT false;

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS scraper_confidence real NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.news_drafts.auto_publish_eligible IS
  'Scraper: gece penceresi + güven/flaş kriterleriyle otonom yayın adayı işaretlendi.';
COMMENT ON COLUMN public.news_drafts.scraper_confidence IS
  '0..1: tam AI gövde > hafif AI (pırlanta) > yalnızca heuristik.';

CREATE OR REPLACE FUNCTION public.merge_news_draft_row(p jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  j jsonb := coalesce(p, '{}'::jsonb);
  v_conf real := coalesce(nullif(trim(j->>'scraper_confidence'), '')::real, 0);
  v_auto boolean := coalesce((j->>'auto_publish_eligible')::boolean, false);
BEGIN
  IF nullif(trim(j->>'source_url'), '') IS NULL THEN
    RAISE EXCEPTION 'merge_news_draft_row: source_url required';
  END IF;

  IF v_conf IS NULL OR v_conf <> v_conf THEN
    v_conf := 0;
  END IF;
  IF v_conf < 0 THEN
    v_conf := 0;
  END IF;
  IF v_conf > 1 THEN
    v_conf := 1;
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
    app_summary,
    social_headline,
    status,
    auto_publish_eligible,
    scraper_confidence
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
    nullif(j->>'app_summary', ''),
    nullif(j->>'social_headline', ''),
    coalesce(nullif(trim(j->>'status'), ''), 'awaiting_edit'),
    v_auto,
    v_conf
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
    app_summary = EXCLUDED.app_summary,
    social_headline = EXCLUDED.social_headline,
    status = EXCLUDED.status,
    auto_publish_eligible = EXCLUDED.auto_publish_eligible,
    scraper_confidence = EXCLUDED.scraper_confidence
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_news_draft_row(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO postgres;

COMMENT ON FUNCTION public.merge_news_draft_row IS
  'Scraper upsert: source_url + auto_publish_eligible + scraper_confidence.';
