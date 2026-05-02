-- Nabız İmparatorluk çekirdeği (sıralı, idempotent; tek seferde uygulanır).
-- Tablo: public.news_drafts (= panel / dokümantasyondaki draft_news).
-- Sıra: (0) ORDER BY / merge için zorunlu sütunlar → (1) norm URL → (2) app/sosyal →
--       (3) dedupe → (4) RPC'ler. Hiçbir fonksiyon veya CTE, sütun yaratılmadan çalışmaz.

-- ---------------------------------------------------------------------------
-- A0) ORDER BY ve merge_news_draft_row için published_at (033 ile aynı semantik)
--     Dedupe CTE: ORDER BY published_at, created_at, id — hepsi tabloda olmalı.
-- ---------------------------------------------------------------------------
ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE public.news_drafts
SET published_at = coalesce(published_at, created_at, now())
WHERE published_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_news_drafts_published_created_desc
  ON public.news_drafts (published_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC NULLS LAST);

-- ---------------------------------------------------------------------------
-- A1) Kaynak URL + normalizasyon sütunları (dedupe ve indekslerden önce)
-- ---------------------------------------------------------------------------
ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS source_url_norm TEXT,
  ADD COLUMN IF NOT EXISTS title_norm TEXT;

-- ---------------------------------------------------------------------------
-- A2) Norm doldurma tetikleyicisi + ifade indeksi (merge upsert ile uyumlu)
-- ---------------------------------------------------------------------------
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

-- İfade indeksi (merge_news_draft_row ON CONFLICT ile uyumlu)
CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_source_url_unique_live
  ON public.news_drafts ((lower(trim(source_url))))
  WHERE nullif(trim(source_url), '') IS NOT NULL;

-- ---------------------------------------------------------------------------
-- B) App + sosyal başlık sütunları
-- ---------------------------------------------------------------------------
ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS app_summary TEXT,
  ADD COLUMN IF NOT EXISTS social_headline TEXT;

COMMENT ON COLUMN public.news_drafts.app_summary IS 'App: başlık altı 1-2 cümle pırlanta özet.';
COMMENT ON COLUMN public.news_drafts.social_headline IS 'Sosyal şablon (elite kart) manşeti; vurucu kısa başlık.';

-- ---------------------------------------------------------------------------
-- C) Mükerrer taslak temizliği (source_url_norm / title_norm artık mevcut)
-- ---------------------------------------------------------------------------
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

-- Tekillik indeksleri (dedupe sonrası güvenle kurulur)
CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_unique_source_url_norm
  ON public.news_drafts (source_url_norm)
  WHERE source_url_norm IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS news_drafts_unique_title_norm_when_url_missing
  ON public.news_drafts (title_norm)
  WHERE source_url_norm IS NULL AND title_norm IS NOT NULL;

-- ---------------------------------------------------------------------------
-- D) Atomik yayın + merge
-- ---------------------------------------------------------------------------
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
    coalesce(nullif(trim(p_title), ''), v_soc_title),
    v_app_sum,
    p_content,
    v_cat,
    v_img,
    coalesce(p_is_breaking, false),
    coalesce(p_show_polling, true),
    coalesce(p_published_at, now()),
    v_src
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
    app_summary,
    social_headline,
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
    nullif(j->>'app_summary', ''),
    nullif(j->>'social_headline', ''),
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
    app_summary = EXCLUDED.app_summary,
    social_headline = EXCLUDED.social_headline,
    status = EXCLUDED.status
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_news_draft_row(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.merge_news_draft_row(jsonb) TO postgres;

COMMENT ON FUNCTION public.merge_news_draft_row IS 'Scraper upsert: source_url ifadesi + tetikleyici source_url_norm ile tekillik.';
