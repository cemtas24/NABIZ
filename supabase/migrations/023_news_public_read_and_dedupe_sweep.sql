-- Akış / panel: news herkese okunur; mükerrer satırlar temizlenir (021 ile uyumlu mantık).

DROP POLICY IF EXISTS "News is publicly readable" ON public.news;
CREATE POLICY "News is publicly readable" ON public.news FOR SELECT USING (true);

UPDATE public.news_drafts d
SET published_news_id = NULL
WHERE published_news_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.news n WHERE n.id = d.published_news_id);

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
