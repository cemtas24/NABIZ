-- Nabız & Arena ölçek: soru–yorum ayrımı, Arena A/B, indeksler, atomik silme, spam alanları.

-- ─── 1) Soru yorumları (Arena soruları ↔ yorumlar; discussions’dan bağımsız) ───
CREATE TABLE IF NOT EXISTS public.question_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_spam BOOLEAN NOT NULL DEFAULT FALSE,
  spam_marked_at TIMESTAMPTZ,
  spam_marked_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_question_comments_q_created
  ON public.question_comments(question_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_question_comments_spam
  ON public.question_comments(is_spam, created_at DESC)
  WHERE is_spam = TRUE;

DROP TRIGGER IF EXISTS trg_question_comments_touch ON public.question_comments;
CREATE TRIGGER trg_question_comments_touch
  BEFORE UPDATE ON public.question_comments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.question_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "question_comments_public_read" ON public.question_comments;
CREATE POLICY "question_comments_public_read" ON public.question_comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "question_comments_insert_own" ON public.question_comments;
CREATE POLICY "question_comments_insert_own" ON public.question_comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "question_comments_update_own" ON public.question_comments;
DROP POLICY IF EXISTS "question_comments_admin_all" ON public.question_comments;

DROP POLICY IF EXISTS "question_comments_admin_update" ON public.question_comments;
CREATE POLICY "question_comments_admin_update" ON public.question_comments FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "question_comments_delete_own" ON public.question_comments;
CREATE POLICY "question_comments_delete_own" ON public.question_comments FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "question_comments_admin_delete" ON public.question_comments;
CREATE POLICY "question_comments_admin_delete" ON public.question_comments FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- ─── 2) reports: question_comment hedefi (RPC ile temizlik) ───────────────────
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('discussion', 'comment', 'question_comment'));

-- ─── 3) Arena: üçüncü şık DB’de boş kalsın ───────────────────────────────────
UPDATE public.questions SET option_c = '' WHERE type = 'arena' AND trim(coalesce(option_c, '')) <> '';

ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS questions_arena_option_c_binary_chk;
ALTER TABLE public.questions
  ADD CONSTRAINT questions_arena_option_c_binary_chk
  CHECK (type <> 'arena' OR trim(coalesce(option_c, '')) = '');

-- ─── 4) Performans indeksleri (questions) ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_questions_type_is_active_created
  ON public.questions(type, is_active, created_at DESC);

-- ─── 5) Arena cevabı: yalnız A/B ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_pulse_answer_respect_question_type()
RETURNS TRIGGER AS $$
DECLARE qtype TEXT;
BEGIN
  SELECT type INTO qtype FROM public.questions WHERE id = NEW.question_id;
  IF qtype IS NULL THEN
    RAISE EXCEPTION 'Soru bulunamadı: %', NEW.question_id;
  END IF;
  IF qtype = 'arena' AND NEW.answer = 'c' THEN
    RAISE EXCEPTION 'Arena sorularında yalnızca A veya B seçilebilir';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pulse_answer_type_guard ON public.pulse_answers;
CREATE TRIGGER trg_pulse_answer_type_guard
  BEFORE INSERT OR UPDATE ON public.pulse_answers
  FOR EACH ROW EXECUTE FUNCTION public.fn_pulse_answer_respect_question_type();

-- ─── 6) Atomik soru silme (ihbarlar + yorumlar + cevaplar + soru) ─────────────
CREATE OR REPLACE FUNCTION public.admin_delete_question(p_question_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.reports
  WHERE target_type = 'question_comment'
    AND target_id IN (SELECT id FROM public.question_comments WHERE question_id = p_question_id);

  DELETE FROM public.question_comments WHERE question_id = p_question_id;

  DELETE FROM public.pulse_answers WHERE question_id = p_question_id;

  DELETE FROM public.questions WHERE id = p_question_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_question(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_question(UUID) TO service_role;
