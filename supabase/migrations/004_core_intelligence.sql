-- Sprint 1: The Core Intelligence
-- Creates: content_pool, discussions, comments, leaderboard, discussion_duel_votes
-- Goal: no anonymous posting, moderated publishing flow via content_pool

CREATE TABLE IF NOT EXISTS content_pool (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type TEXT NOT NULL CHECK (content_type IN ('discussion', 'comment')),
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'ai')),
  payload JSONB NOT NULL,
  moderation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  moderation_reason TEXT,
  legal_score NUMERIC(5,2),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'rejected')),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS discussions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'gundem',
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duel_left_label TEXT NOT NULL,
  duel_right_label TEXT NOT NULL,
  duel_left_votes INTEGER NOT NULL DEFAULT 0,
  duel_right_votes INTEGER NOT NULL DEFAULT 0,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  content_pool_id UUID UNIQUE REFERENCES content_pool(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  discussion_id UUID NOT NULL REFERENCES discussions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  content_pool_id UUID UNIQUE REFERENCES content_pool(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS discussion_duel_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  discussion_id UUID NOT NULL REFERENCES discussions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  side TEXT NOT NULL CHECK (side IN ('left', 'right')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(discussion_id, user_id)
);

CREATE TABLE IF NOT EXISTS leaderboard (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  social_credit INTEGER NOT NULL DEFAULT 0,
  duel_participation INTEGER NOT NULL DEFAULT 0,
  discussion_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_pool_status_created ON content_pool(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discussions_created ON discussions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discussions_category ON discussions(category);
CREATE INDEX IF NOT EXISTS idx_comments_discussion_created ON comments(discussion_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_duel_votes_discussion ON discussion_duel_votes(discussion_id);
CREATE INDEX IF NOT EXISTS idx_leaderboard_credit ON leaderboard(social_credit DESC);

CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_discussions_touch_updated_at ON discussions;
CREATE TRIGGER trg_discussions_touch_updated_at
  BEFORE UPDATE ON discussions
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS trg_comments_touch_updated_at ON comments;
CREATE TRIGGER trg_comments_touch_updated_at
  BEFORE UPDATE ON comments
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

ALTER TABLE content_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE discussions ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE discussion_duel_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "content_pool_select_visible" ON content_pool;
CREATE POLICY "content_pool_select_visible" ON content_pool
  FOR SELECT USING (status = 'published' OR created_by = auth.uid());

DROP POLICY IF EXISTS "content_pool_insert_authenticated" ON content_pool;
CREATE POLICY "content_pool_insert_authenticated" ON content_pool
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());

DROP POLICY IF EXISTS "content_pool_update_authenticated" ON content_pool;
CREATE POLICY "content_pool_update_authenticated" ON content_pool
  FOR UPDATE USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "discussions_public_read" ON discussions;
CREATE POLICY "discussions_public_read" ON discussions
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "discussions_insert_authenticated" ON discussions;
CREATE POLICY "discussions_insert_authenticated" ON discussions
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND creator_id = auth.uid());

DROP POLICY IF EXISTS "discussions_update_authenticated" ON discussions;
CREATE POLICY "discussions_update_authenticated" ON discussions
  FOR UPDATE USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "comments_public_read" ON comments;
CREATE POLICY "comments_public_read" ON comments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "comments_insert_authenticated" ON comments;
CREATE POLICY "comments_insert_authenticated" ON comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS "comments_update_authenticated" ON comments;
CREATE POLICY "comments_update_authenticated" ON comments
  FOR UPDATE USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "duel_votes_public_read" ON discussion_duel_votes;
CREATE POLICY "duel_votes_public_read" ON discussion_duel_votes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "duel_votes_insert_authenticated" ON discussion_duel_votes;
CREATE POLICY "duel_votes_insert_authenticated" ON discussion_duel_votes
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS "leaderboard_public_read" ON leaderboard;
CREATE POLICY "leaderboard_public_read" ON leaderboard
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "leaderboard_insert_authenticated" ON leaderboard;
CREATE POLICY "leaderboard_insert_authenticated" ON leaderboard
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS "leaderboard_update_authenticated" ON leaderboard;
CREATE POLICY "leaderboard_update_authenticated" ON leaderboard
  FOR UPDATE USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE OR REPLACE FUNCTION update_leaderboard_metrics(
  p_user_id UUID,
  p_credit_delta INTEGER DEFAULT 0,
  p_duel_delta INTEGER DEFAULT 0,
  p_discussion_delta INTEGER DEFAULT 0,
  p_comment_delta INTEGER DEFAULT 0
) RETURNS VOID AS $$
BEGIN
  INSERT INTO leaderboard (user_id, social_credit, duel_participation, discussion_count, comment_count)
  VALUES (p_user_id, GREATEST(0, p_credit_delta), GREATEST(0, p_duel_delta), GREATEST(0, p_discussion_delta), GREATEST(0, p_comment_delta))
  ON CONFLICT (user_id) DO UPDATE
  SET social_credit = GREATEST(0, leaderboard.social_credit + p_credit_delta),
      duel_participation = GREATEST(0, leaderboard.duel_participation + p_duel_delta),
      discussion_count = GREATEST(0, leaderboard.discussion_count + p_discussion_delta),
      comment_count = GREATEST(0, leaderboard.comment_count + p_comment_delta),
      updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

