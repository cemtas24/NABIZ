-- Schema repair: requested minimal structure for social media hub.

CREATE TABLE IF NOT EXISTS public.social_media_contents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  news_id UUID REFERENCES public.news(id) ON DELETE SET NULL,
  image_url TEXT,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.social_media_contents
  ADD COLUMN IF NOT EXISTS news_id UUID REFERENCES public.news(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS caption TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_social_media_contents_created_desc
  ON public.social_media_contents (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_social_media_contents_news
  ON public.social_media_contents (news_id);

ALTER TABLE public.social_media_contents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "social_media_contents_admin_read" ON public.social_media_contents;
DROP POLICY IF EXISTS "social_media_contents_admin_all" ON public.social_media_contents;
DROP POLICY IF EXISTS "social_media_contents_admin_select" ON public.social_media_contents;
DROP POLICY IF EXISTS "social_media_contents_admin_insert" ON public.social_media_contents;
DROP POLICY IF EXISTS "social_media_contents_admin_update" ON public.social_media_contents;
DROP POLICY IF EXISTS "social_media_contents_admin_delete" ON public.social_media_contents;

CREATE POLICY "social_media_contents_admin_select" ON public.social_media_contents
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

CREATE POLICY "social_media_contents_admin_insert" ON public.social_media_contents
  FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

CREATE POLICY "social_media_contents_admin_update" ON public.social_media_contents
  FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

CREATE POLICY "social_media_contents_admin_delete" ON public.social_media_contents
  FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.social_media_contents;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END
$pub$;
