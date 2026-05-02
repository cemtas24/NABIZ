-- User content reports (ihbar) + Gemini triage via Edge Function `content-report`

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('discussion', 'comment')),
  target_id UUID NOT NULL,
  discussion_id UUID REFERENCES public.discussions(id) ON DELETE SET NULL,
  content_snapshot TEXT NOT NULL,
  user_note TEXT,
  gemini_analysis TEXT NOT NULL DEFAULT '',
  suggested_category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_target ON public.reports(target_type, target_id);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
