-- 008_arena_dashboard.sql ÖNCESİ: stock_games + RLS + Realtime (008 aynı tabloda policy DROP eder)
-- Arena / mobil: günlük borsa tahmin oyunu + takip edilen varlık satırları + Arena metadata

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS stock_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  display_name TEXT NOT NULL,
  ref_price NUMERIC(14,4) NOT NULL,
  close_price NUMERIC(14,4),
  result TEXT CHECK (result IS NULL OR result IN ('up', 'down')),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  closes_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(symbol, date)
);

COMMENT ON TABLE stock_games IS 'Borsa Nabzı: sembol/gün bazlı oyun; metadata ile Arena panelinden ekonomi bağlamı ve ek alanlar.';
COMMENT ON COLUMN stock_games.metadata IS 'Örn: {"source":"arena","economy_tags":[],"note":"..."} — ekonomi haberleri news tablosunda; burada oyun/satır bağlamı.';

ALTER TABLE stock_games ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE stock_games ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stock_games ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_stock_games_date ON stock_games(date DESC, symbol);
CREATE INDEX IF NOT EXISTS idx_stock_games_symbol ON stock_games(symbol);

DROP TRIGGER IF EXISTS trg_stock_games_touch ON stock_games;
CREATE TRIGGER trg_stock_games_touch
  BEFORE UPDATE ON stock_games
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE IF NOT EXISTS stock_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES stock_games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prediction TEXT NOT NULL CHECK (prediction IN ('up', 'down')),
  is_correct BOOLEAN,
  points_earned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(game_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_answers_user ON stock_answers(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_answers_game ON stock_answers(game_id);

ALTER TABLE stock_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stock_games_read" ON stock_games;
CREATE POLICY "stock_games_read" ON stock_games
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "service_manage_stock_games" ON stock_games;
CREATE POLICY "service_manage_stock_games" ON stock_games
  FOR ALL USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "stock_games_admin_all" ON stock_games;
CREATE POLICY "stock_games_admin_all" ON stock_games
  FOR ALL
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

DROP POLICY IF EXISTS "stock_answers_insert" ON stock_answers;
CREATE POLICY "stock_answers_insert" ON stock_answers
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "stock_answers_read" ON stock_answers;
CREATE POLICY "stock_answers_read" ON stock_answers
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "service_manage_stock_answers" ON stock_answers;
CREATE POLICY "service_manage_stock_answers" ON stock_answers
  FOR ALL USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE stock_games;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$pub$;
