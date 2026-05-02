-- Nabız / Arena ayrımı (pulse_questions.app), admin silme/güncelleme,
-- haber yorumları tablosu ve yorum silme politikaları.

-- ─── pulse_questions: uygulama alanı (Nabız kültür kartı vs Arena) ───────────
ALTER TABLE pulse_questions
  ADD COLUMN IF NOT EXISTS app TEXT NOT NULL DEFAULT 'nabiz'
  CHECK (app IN ('nabiz', 'arena'));

COMMENT ON COLUMN pulse_questions.app IS 'nabiz: elit Nabız anketi; arena: Arena akışı anketleri';

CREATE INDEX IF NOT EXISTS idx_pulse_questions_app_created
  ON pulse_questions(app, created_at DESC);

-- Mevcut satırlar varsayılan nabiz kalır; CHECK yeni constraint ile uyumlu.

DROP POLICY IF EXISTS "pulse_questions_admin_delete" ON pulse_questions;
CREATE POLICY "pulse_questions_admin_delete" ON pulse_questions FOR DELETE
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "pulse_questions_admin_update" ON pulse_questions;
CREATE POLICY "pulse_questions_admin_update" ON pulse_questions FOR UPDATE
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- ─── Haber yorumları (Arena / haber akışı) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS news_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  news_id UUID NOT NULL REFERENCES news(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_news_comments_news_created
  ON news_comments(news_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_news_comments_user_created
  ON news_comments(user_id, created_at DESC);

ALTER TABLE news_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "news_comments_public_read" ON news_comments;
CREATE POLICY "news_comments_public_read" ON news_comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "news_comments_insert_own" ON news_comments;
CREATE POLICY "news_comments_insert_own" ON news_comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = user_id);

DROP POLICY IF EXISTS "news_comments_delete_own" ON news_comments;
CREATE POLICY "news_comments_delete_own" ON news_comments
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "news_comments_admin_delete" ON news_comments;
CREATE POLICY "news_comments_admin_delete" ON news_comments
  FOR DELETE USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- ─── Arena tartışma yorumları: admin tek tık silme ───────────────────────────
DROP POLICY IF EXISTS "comments_delete_own" ON comments;
CREATE POLICY "comments_delete_own" ON comments
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_admin_delete" ON comments;
CREATE POLICY "comments_admin_delete" ON comments
  FOR DELETE USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));
