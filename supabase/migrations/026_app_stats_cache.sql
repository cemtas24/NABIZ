CREATE TABLE IF NOT EXISTS public.app_stats (
  stat_key TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('finance', 'sports', 'weather')),
  payload JSONB NOT NULL,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  is_stale BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_stats_category ON public.app_stats (category);
CREATE INDEX IF NOT EXISTS idx_app_stats_expires_at ON public.app_stats (expires_at);

ALTER TABLE public.app_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_stats_public_read" ON public.app_stats;
CREATE POLICY "app_stats_public_read"
ON public.app_stats
FOR SELECT
USING (TRUE);

DROP POLICY IF EXISTS "app_stats_service_write" ON public.app_stats;
CREATE POLICY "app_stats_service_write"
ON public.app_stats
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');
