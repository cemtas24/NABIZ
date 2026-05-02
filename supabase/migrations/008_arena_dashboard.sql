-- Arena Dashboard: admin bayrağı, haber taslakları, admin RLS, Realtime yayını
-- Mobil uygulama Supabase Realtime ile bu tabloları dinlediğinde anında güncellenir.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN users.is_admin IS 'Arena Dashboard: yalnızca true olanlar panel + yazma API';

CREATE TABLE IF NOT EXISTS news_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_input TEXT NOT NULL DEFAULT '',
  editorial_title TEXT,
  editorial_summary TEXT,
  editorial_body TEXT,
  image_url TEXT,
  category TEXT NOT NULL DEFAULT 'gundem'
    CHECK (category IN ('ekonomi', 'spor', 'gundem', 'dunya', 'teknoloji', 'siyaset')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'published')),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  published_news_id UUID REFERENCES news(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_news_drafts_status ON news_drafts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_drafts_created_by ON news_drafts(created_by);

DROP TRIGGER IF EXISTS trg_news_drafts_touch ON news_drafts;
CREATE TRIGGER trg_news_drafts_touch
  BEFORE UPDATE ON news_drafts
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

ALTER TABLE news_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "news_drafts_admin_all" ON news_drafts;
CREATE POLICY "news_drafts_admin_all" ON news_drafts FOR ALL
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- Haber: genel insert/update politikalarını daralt — yalnızca admin
DROP POLICY IF EXISTS "Authenticated users can insert news" ON news;
DROP POLICY IF EXISTS "Authenticated users can update news" ON news;

CREATE POLICY "News admin insert" ON news FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
  );

CREATE POLICY "News admin update" ON news FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
  );

CREATE POLICY "News admin delete" ON news FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE)
  );

-- Borsa oyunu: admin yönetimi (mobil okumaya devam)
DROP POLICY IF EXISTS "stock_games_admin_all" ON stock_games;
CREATE POLICY "stock_games_admin_all" ON stock_games FOR ALL
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- Lig: daralt + admin tam güncelleme
DROP POLICY IF EXISTS "leaderboard_update_authenticated" ON leaderboard;
CREATE POLICY "leaderboard_update_own" ON leaderboard FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "leaderboard_admin_update" ON leaderboard;
CREATE POLICY "leaderboard_admin_update" ON leaderboard FOR UPDATE
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.is_admin IS TRUE));

-- Realtime (Supabase: Database → Replication ile de eklenebilir)
DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE news;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$pub$;

DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE stock_games;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$pub$;

DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE leaderboard;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$pub$;

DO $pub$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE news_drafts;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$pub$;
