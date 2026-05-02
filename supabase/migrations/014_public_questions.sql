-- 014 — Sıfır kilometre: public.questions bağımsız; pulse_questions kaldırılır;
-- pulse_answers yeniden kurulur ve yalnızca questions(id) ile çalışır.
-- Eski veriye taşıma yok.

DO $drop_trg$
BEGIN
  IF to_regclass('public.pulse_answers') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_pulse_counts ON public.pulse_answers;
  END IF;
END
$drop_trg$;

DROP TABLE IF EXISTS public.pulse_answers CASCADE;
DROP TABLE IF EXISTS public.pulse_questions CASCADE;
DROP TABLE IF EXISTS public.questions CASCADE;

CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL CHECK (type IN ('nabiz', 'arena')),
  category TEXT NOT NULL DEFAULT 'gundem',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  count_a INTEGER NOT NULL DEFAULT 0,
  count_b INTEGER NOT NULL DEFAULT 0,
  count_c INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_questions_type_created ON public.questions(type, created_at DESC);

CREATE TABLE public.pulse_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (answer IN ('a', 'b', 'c')),
  city TEXT,
  age_group TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(question_id, user_id)
);

CREATE INDEX idx_pulse_answers_question_id ON public.pulse_answers(question_id);

DROP TRIGGER IF EXISTS trg_sync_pulse_counts ON public.pulse_answers;

CREATE OR REPLACE FUNCTION public.fn_sync_pulse_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.questions
  SET
    count_a = (SELECT COUNT(*) FROM public.pulse_answers WHERE question_id = NEW.question_id AND answer = 'a'),
    count_b = (SELECT COUNT(*) FROM public.pulse_answers WHERE question_id = NEW.question_id AND answer = 'b'),
    count_c = (SELECT COUNT(*) FROM public.pulse_answers WHERE question_id = NEW.question_id AND answer = 'c')
  WHERE id = NEW.question_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_sync_pulse_counts
  AFTER INSERT ON public.pulse_answers
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_pulse_counts();

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pulse_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "questions_public_read" ON public.questions;
CREATE POLICY "questions_public_read" ON public.questions FOR SELECT USING (true);

DROP POLICY IF EXISTS "questions_admin_insert" ON public.questions;
CREATE POLICY "questions_admin_insert" ON public.questions FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "questions_admin_update" ON public.questions;
CREATE POLICY "questions_admin_update" ON public.questions FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "questions_admin_delete" ON public.questions;
CREATE POLICY "questions_admin_delete" ON public.questions FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "Pulse answers are publicly readable" ON public.pulse_answers;
CREATE POLICY "Pulse answers are publicly readable" ON public.pulse_answers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can answer pulse" ON public.pulse_answers;
CREATE POLICY "Authenticated users can answer pulse" ON public.pulse_answers FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);
