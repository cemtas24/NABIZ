-- YIKICI: Tüm haber teli ve taslakları sıfırlar; unique kilitleri teyit eder; panel listesi için tekil görünüm.
-- Uygulamadan ÖNCE yedek alın. Oylama / yorumlar news CASCADE ile silinir.

-- 1) Nükleer temizlik
DELETE FROM public.news;
DELETE FROM public.news_drafts;

-- 2) Unique indeksler (DB seviyesinde ikinci kayıt yasak — yoksa oluştur)
DROP INDEX IF EXISTS public.news_unique_title_normalized;
DROP INDEX IF EXISTS public.news_unique_source_url_normalized;

CREATE UNIQUE INDEX news_unique_title_normalized
  ON public.news (lower(trim(both from title)));

CREATE UNIQUE INDEX news_unique_source_url_normalized
  ON public.news (lower(trim(both from source_url)))
  WHERE source_url IS NOT NULL AND length(trim(both from source_url)) > 0;

COMMENT ON INDEX public.news_unique_title_normalized IS 'Aynı normalize başlık ile ikinci satır insert edilemez.';
COMMENT ON INDEX public.news_unique_source_url_normalized IS 'Aynı normalize source_url ile ikinci satır insert edilemez (dolu URL).';

-- 3) Panel: kazara sızsa bile başlık veya URL başına tek satır (DISTINCT ON mantığı)
CREATE OR REPLACE VIEW public.news_admin_distinct AS
SELECT n.*
FROM public.news n
INNER JOIN (
  SELECT id
  FROM (
    SELECT id,
      ROW_NUMBER() OVER (
        PARTITION BY COALESCE(
          NULLIF(lower(trim(both from source_url)), ''),
          'title:' || lower(trim(both from title))
        )
        ORDER BY published_at DESC NULLS LAST, id DESC
      ) AS rn
    FROM public.news
  ) z
  WHERE z.rn = 1
) u ON n.id = u.id
ORDER BY n.published_at DESC NULLS LAST;

COMMENT ON VIEW public.news_admin_distinct IS 'Arena panel Yayındaki Haberler: URL veya başlık başına en güncel tek satır.';

GRANT SELECT ON public.news_admin_distinct TO anon, authenticated, service_role;
