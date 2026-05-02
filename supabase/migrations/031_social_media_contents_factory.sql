-- Nabız Elite social media content factory
-- AI özet + görsel render çıktıları için saklama tablosu.

CREATE TABLE IF NOT EXISTS public.social_media_contents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id UUID REFERENCES public.news_drafts(id) ON DELETE SET NULL,
  source_url TEXT,
  title TEXT,
  summary TEXT NOT NULL,
  image_url TEXT,
  platform_targets TEXT[] NOT NULL DEFAULT ARRAY['x','instagram','tiktok']::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.news_drafts
  ADD COLUMN IF NOT EXISTS social_media_url TEXT;

CREATE INDEX IF NOT EXISTS idx_social_media_contents_created_desc
  ON public.social_media_contents (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_social_media_contents_source_url
  ON public.social_media_contents (lower(trim(both from source_url)));

ALTER TABLE public.social_media_contents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "social_media_contents_admin_read" ON public.social_media_contents;
CREATE POLICY "social_media_contents_admin_read" ON public.social_media_contents
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );

DROP POLICY IF EXISTS "social_media_contents_admin_all" ON public.social_media_contents;
CREATE POLICY "social_media_contents_admin_all" ON public.social_media_contents
  FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
    OR lower(trim(both from auth.jwt() ->> 'email')) = 'cmtas24@gmail.com'
  );
