-- ═══════════════════════════════════════════════════════════
-- NABIZ — Core Master Migration 002
-- Adds: vote triggers, draft/published questions, stock game,
--       badge function, sector leaderboard, pulse count sync
-- ═══════════════════════════════════════════════════════════

-- ─── 1. Extend existing tables ───────────────────────────────────────────────

-- news: add denormalized vote counts + custom labels
ALTER TABLE news
  ADD COLUMN IF NOT EXISTS vote_a_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vote_b_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vote_a_label TEXT,
  ADD COLUMN IF NOT EXISTS vote_b_label TEXT;

-- pulse_questions: add denormalized counts + option_c optional
ALTER TABLE pulse_questions
  ADD COLUMN IF NOT EXISTS count_a INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS count_b INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS count_c INTEGER NOT NULL DEFAULT 0;

-- Make option_c optional on pulse_questions (was NOT NULL)
ALTER TABLE pulse_questions
  ALTER COLUMN option_c DROP NOT NULL;

-- Make option_c optional on predictions (was NOT NULL)
ALTER TABLE predictions
  ALTER COLUMN option_c DROP NOT NULL;

-- user_points: expand allowed actions
ALTER TABLE user_points
  DROP CONSTRAINT IF EXISTS user_points_action_check;
ALTER TABLE user_points
  ADD CONSTRAINT user_points_action_check
  CHECK (action IN (
    'quiz','wordle','prediction','vote','daily_login','pulse',
    'streak_bonus','quiz_bonus','borsa','nabiz_vote'
  ));

-- ─── 2. Vote count auto-sync trigger ────────────────────────────────────────

CREATE OR REPLACE FUNCTION fn_sync_vote_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE news
  SET
    vote_a_count = (SELECT COUNT(*) FROM votes WHERE news_id = NEW.news_id AND option = 'a'),
    vote_b_count = (SELECT COUNT(*) FROM votes WHERE news_id = NEW.news_id AND option = 'b')
  WHERE id = NEW.news_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_vote_counts ON votes;
CREATE TRIGGER trg_sync_vote_counts
  AFTER INSERT ON votes
  FOR EACH ROW EXECUTE FUNCTION fn_sync_vote_counts();

-- ─── 3. Pulse count auto-sync trigger ───────────────────────────────────────

CREATE OR REPLACE FUNCTION fn_sync_pulse_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE pulse_questions
  SET
    count_a = (SELECT COUNT(*) FROM pulse_answers WHERE question_id = NEW.question_id AND answer = 'a'),
    count_b = (SELECT COUNT(*) FROM pulse_answers WHERE question_id = NEW.question_id AND answer = 'b'),
    count_c = (SELECT COUNT(*) FROM pulse_answers WHERE question_id = NEW.question_id AND answer = 'c')
  WHERE id = NEW.question_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_pulse_counts ON pulse_answers;
CREATE TRIGGER trg_sync_pulse_counts
  AFTER INSERT ON pulse_answers
  FOR EACH ROW EXECUTE FUNCTION fn_sync_pulse_counts();

-- ─── 4. Draft questions (AI-generated, pending review) ──────────────────────

CREATE TABLE IF NOT EXISTS draft_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct TEXT NOT NULL CHECK (correct IN ('a','b','c','d')),
  category TEXT DEFAULT 'gundem',
  news_ref TEXT,
  difficulty INTEGER DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 5),
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected')),
  ai_model TEXT DEFAULT 'claude-haiku-4-5',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── 5. Published questions (promoted from draft or manually created) ────────

CREATE TABLE IF NOT EXISTS published_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct TEXT NOT NULL CHECK (correct IN ('a','b','c','d')),
  category TEXT DEFAULT 'gundem',
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  order_num INTEGER DEFAULT 1,
  source TEXT DEFAULT 'ai' CHECK (source IN ('manual','ai')),
  published_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_published_questions_date
  ON published_questions(date, order_num);
CREATE INDEX IF NOT EXISTS idx_draft_questions_status
  ON draft_questions(status, created_at DESC);

-- ─── 6. Stock prediction game (Borsa Nabzı) ─────────────────────────────────

CREATE TABLE IF NOT EXISTS stock_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,          -- e.g. 'USDTRY', 'XU100', 'ALTIN'
  display_name TEXT NOT NULL,    -- e.g. 'Dolar/TL'
  ref_price NUMERIC(14,4) NOT NULL,
  close_price NUMERIC(14,4),
  result TEXT CHECK (result IN ('up','down')),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  closes_at TIMESTAMPTZ,
  UNIQUE(symbol, date)
);

CREATE TABLE IF NOT EXISTS stock_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES stock_games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prediction TEXT NOT NULL CHECK (prediction IN ('up','down')),
  is_correct BOOLEAN,
  points_earned INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(game_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_games_date ON stock_games(date, symbol);
CREATE INDEX IF NOT EXISTS idx_stock_answers_user ON stock_answers(user_id, created_at DESC);

-- ─── 7. RLS for new tables ───────────────────────────────────────────────────

ALTER TABLE draft_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "draft_questions_read" ON draft_questions;
CREATE POLICY "draft_questions_read" ON draft_questions FOR SELECT USING (true);

DROP POLICY IF EXISTS "published_questions_read" ON published_questions;
CREATE POLICY "published_questions_read" ON published_questions FOR SELECT USING (true);

DROP POLICY IF EXISTS "stock_games_read" ON stock_games;
CREATE POLICY "stock_games_read" ON stock_games FOR SELECT USING (true);

DROP POLICY IF EXISTS "stock_answers_insert" ON stock_answers;
CREATE POLICY "stock_answers_insert" ON stock_answers FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "stock_answers_read" ON stock_answers;
CREATE POLICY "stock_answers_read" ON stock_answers FOR SELECT
  USING (auth.uid() = user_id);

-- Service role can manage content tables
DROP POLICY IF EXISTS "service_manage_draft" ON draft_questions;
CREATE POLICY "service_manage_draft" ON draft_questions FOR ALL
  USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "service_manage_published" ON published_questions;
CREATE POLICY "service_manage_published" ON published_questions FOR ALL
  USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "service_manage_stock_games" ON stock_games;
CREATE POLICY "service_manage_stock_games" ON stock_games FOR ALL
  USING (auth.role() = 'service_role');

-- ─── 8. Promote draft → published ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION promote_draft_question(
  p_draft_id UUID,
  p_date DATE DEFAULT CURRENT_DATE,
  p_order INTEGER DEFAULT 1
) RETURNS UUID AS $$
DECLARE
  v_new_id UUID;
BEGIN
  INSERT INTO published_questions
    (question, option_a, option_b, option_c, option_d, correct, category, date, order_num, source)
  SELECT question, option_a, option_b, option_c, option_d, correct, category, p_date, p_order, 'ai'
  FROM draft_questions
  WHERE id = p_draft_id
  RETURNING id INTO v_new_id;

  UPDATE draft_questions SET status = 'approved' WHERE id = p_draft_id;
  RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── 9. Sector leaderboard ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION get_sector_leaderboard(
  p_action TEXT,
  p_limit INTEGER DEFAULT 20
) RETURNS TABLE(
  id UUID,
  username TEXT,
  city TEXT,
  avatar_url TEXT,
  total_sector_points BIGINT
) AS $$
  SELECT
    u.id,
    u.username,
    u.city,
    u.avatar_url,
    SUM(up.points)::BIGINT AS total_sector_points
  FROM user_points up
  JOIN users u ON u.id = up.user_id
  WHERE up.action = p_action
  GROUP BY u.id, u.username, u.city, u.avatar_url
  ORDER BY total_sector_points DESC
  LIMIT p_limit;
$$ LANGUAGE sql SECURITY DEFINER;

-- ─── 10. Dynamic badge computation ──────────────────────────────────────────

CREATE OR REPLACE FUNCTION get_user_badges(p_user_id UUID)
RETURNS TEXT[] AS $$
DECLARE
  v_result TEXT[] := '{}';
  v_streak INTEGER;
  v_correct_quiz INTEGER;
BEGIN
  -- first_vote: has voted on any news
  IF EXISTS(SELECT 1 FROM votes WHERE user_id = p_user_id LIMIT 1) THEN
    v_result := array_append(v_result, 'first_vote');
  END IF;

  -- quiz_5: at least 5 correct quiz answers
  SELECT COUNT(*) INTO v_correct_quiz
  FROM quiz_answers WHERE user_id = p_user_id AND is_correct = true;
  IF v_correct_quiz >= 5 THEN
    v_result := array_append(v_result, 'quiz_5');
  END IF;

  -- wordle: solved at least one wordle
  IF EXISTS(SELECT 1 FROM wordle_results WHERE user_id = p_user_id AND solved = true LIMIT 1) THEN
    v_result := array_append(v_result, 'wordle');
  END IF;

  -- streak badges
  SELECT streak INTO v_streak FROM users WHERE id = p_user_id;
  IF v_streak >= 7  THEN v_result := array_append(v_result, 'streak_7');  END IF;
  IF v_streak >= 30 THEN v_result := array_append(v_result, 'streak_30'); END IF;

  -- prediction: at least one correct prediction
  IF EXISTS(
    SELECT 1 FROM prediction_answers pa
    JOIN predictions p ON p.id = pa.prediction_id
    WHERE pa.user_id = p_user_id
      AND p.correct_answer IS NOT NULL
      AND pa.answer = p.correct_answer
    LIMIT 1
  ) THEN
    v_result := array_append(v_result, 'prediction');
  END IF;

  -- borsa: at least one correct stock prediction
  IF EXISTS(
    SELECT 1 FROM stock_answers
    WHERE user_id = p_user_id AND is_correct = true
    LIMIT 1
  ) THEN
    v_result := array_append(v_result, 'borsa');
  END IF;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── 11. Seed sample stock games ────────────────────────────────────────────

INSERT INTO stock_games (symbol, display_name, ref_price, date, closes_at)
VALUES
  ('USDTRY', 'Dolar / TL',   38.50, CURRENT_DATE, CURRENT_DATE + INTERVAL '18 hours'),
  ('XU100',  'BIST 100',  9900.00, CURRENT_DATE, CURRENT_DATE + INTERVAL '7 hours'),
  ('ALTIN',  'Altın (gr)', 3200.00, CURRENT_DATE, CURRENT_DATE + INTERVAL '18 hours')
ON CONFLICT (symbol, date) DO NOTHING;
