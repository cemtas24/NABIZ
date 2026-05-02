CREATE TABLE IF NOT EXISTS public.live_stats (
  stat_key TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('finance', 'sports', 'weather')),
  league_key TEXT,
  payload JSONB NOT NULL,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_stats_category ON public.live_stats (category);
CREATE INDEX IF NOT EXISTS idx_live_stats_league_key ON public.live_stats (league_key);
CREATE INDEX IF NOT EXISTS idx_live_stats_expires_at ON public.live_stats (expires_at);

ALTER TABLE public.live_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "live_stats_public_read" ON public.live_stats;
CREATE POLICY "live_stats_public_read"
ON public.live_stats
FOR SELECT
USING (TRUE);

DROP POLICY IF EXISTS "live_stats_service_write" ON public.live_stats;
CREATE POLICY "live_stats_service_write"
ON public.live_stats
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');
