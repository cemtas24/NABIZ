-- Panel: news_drafts + news yazma için tek, sarsılmaz admin kapısı (authenticated JWT).
-- SECURITY DEFINER yardımcı: public.users satırı gecikse bile güvenilir e-posta ile eşleşme.

CREATE OR REPLACE FUNCTION public.is_dashboard_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from coalesce(auth.jwt() ->> 'email', ''))) = 'cmtas24@gmail.com';
$$;

REVOKE ALL ON FUNCTION public.is_dashboard_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_dashboard_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_dashboard_admin() TO service_role;

-- news_drafts: tek FOR ALL yerine açık CRUD
ALTER TABLE public.news_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "news_drafts_admin_all" ON public.news_drafts;
DROP POLICY IF EXISTS "news_drafts_select" ON public.news_drafts;
DROP POLICY IF EXISTS "news_drafts_insert" ON public.news_drafts;
DROP POLICY IF EXISTS "news_drafts_update" ON public.news_drafts;
DROP POLICY IF EXISTS "news_drafts_delete" ON public.news_drafts;

CREATE POLICY "news_drafts_select" ON public.news_drafts
  FOR SELECT TO authenticated
  USING (public.is_dashboard_admin());

CREATE POLICY "news_drafts_insert" ON public.news_drafts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_dashboard_admin());

CREATE POLICY "news_drafts_update" ON public.news_drafts
  FOR UPDATE TO authenticated
  USING (public.is_dashboard_admin())
  WITH CHECK (public.is_dashboard_admin());

CREATE POLICY "news_drafts_delete" ON public.news_drafts
  FOR DELETE TO authenticated
  USING (public.is_dashboard_admin());

-- news: yazma (SELECT hâlâ 001'deki herkese açık politika ile kalır)
DROP POLICY IF EXISTS "News admin insert" ON public.news;
DROP POLICY IF EXISTS "News admin update" ON public.news;
DROP POLICY IF EXISTS "News admin delete" ON public.news;
DROP POLICY IF EXISTS "news_admin_insert" ON public.news;
DROP POLICY IF EXISTS "news_admin_update" ON public.news;
DROP POLICY IF EXISTS "news_admin_delete" ON public.news;

CREATE POLICY "news_admin_insert" ON public.news
  FOR INSERT TO authenticated
  WITH CHECK (public.is_dashboard_admin());

CREATE POLICY "news_admin_update" ON public.news
  FOR UPDATE TO authenticated
  USING (public.is_dashboard_admin())
  WITH CHECK (public.is_dashboard_admin());

CREATE POLICY "news_admin_delete" ON public.news
  FOR DELETE TO authenticated
  USING (public.is_dashboard_admin());
