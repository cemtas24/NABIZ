-- Panel: public.users satırı gecikmiş olsa bile güvenilir admin e-postası news / news_drafts üzerinde yazabilsin.
-- (FK created_by hâlâ auth.uid ile public.users arasında; kullanıcı satırı yoksa taslak INSERT yine de başarısız olabilir.)

DROP POLICY IF EXISTS "News admin insert" ON public.news;
CREATE POLICY "News admin insert" ON public.news FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

DROP POLICY IF EXISTS "News admin update" ON public.news;
CREATE POLICY "News admin update" ON public.news FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

DROP POLICY IF EXISTS "News admin delete" ON public.news;
CREATE POLICY "News admin delete" ON public.news FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

DROP POLICY IF EXISTS "news_drafts_admin_all" ON public.news_drafts;
CREATE POLICY "news_drafts_admin_all" ON public.news_drafts FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );
