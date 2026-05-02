-- Nabız: mükerrer haberleri temizle, kaynak URL + başlık benzersizliği (yalnızca panel YAYINLA ile insert).

ALTER TABLE public.news ADD COLUMN IF NOT EXISTS source_url TEXT;

COMMENT ON COLUMN public.news.source_url IS 'Orijinal makale URL; mükerrer önleme ve izlenebilirlik (editör taslağından).';

-- Silinen haberlere asılı kalan taslak referanslarını kopar
UPDATE public.news_drafts d
SET published_news_id = NULL
WHERE published_news_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.news n WHERE n.id = d.published_news_id);

-- Aynı source_url (dolu satırlar): en güncel kaydı tut
DELETE FROM public.news n
WHERE n.id IN (
  SELECT id FROM (
    SELECT id,
      ROW_NUMBER() OVER (
        PARTITION BY lower(trim(both from n2.source_url))
        ORDER BY n2.published_at DESC NULLS LAST, n2.created_at DESC NULLS LAST, n2.id
      ) AS rn
    FROM public.news n2
    WHERE n2.source_url IS NOT NULL AND length(trim(both from n2.source_url)) > 0
  ) x
  WHERE x.rn > 1
);

-- Aynı başlık (normalize): en güncel kaydı tut
DELETE FROM public.news n
WHERE n.id IN (
  SELECT id FROM (
    SELECT id,
      ROW_NUMBER() OVER (
        PARTITION BY lower(trim(both from n2.title))
        ORDER BY n2.published_at DESC NULLS LAST, n2.created_at DESC NULLS LAST, n2.id
      ) AS rn
    FROM public.news n2
  ) x
  WHERE x.rn > 1
);

UPDATE public.news_drafts d
SET published_news_id = NULL
WHERE published_news_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.news n WHERE n.id = d.published_news_id);

-- Veritabanı seviyesinde ikinci kez aynı başlık / aynı URL ile insert engeli
CREATE UNIQUE INDEX IF NOT EXISTS news_unique_title_normalized
  ON public.news (lower(trim(both from title)));

CREATE UNIQUE INDEX IF NOT EXISTS news_unique_source_url_normalized
  ON public.news (lower(trim(both from source_url)))
  WHERE source_url IS NOT NULL AND length(trim(both from source_url)) > 0;
