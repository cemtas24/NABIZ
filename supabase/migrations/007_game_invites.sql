-- Game invites for friend-versus matches
CREATE TABLE IF NOT EXISTS game_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id TEXT NOT NULL,
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_game_invites_to_user_status
  ON game_invites(to_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_game_invites_from_user
  ON game_invites(from_user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_pending_game_invite
  ON game_invites(game_id, from_user_id, to_user_id)
  WHERE status = 'pending';

ALTER TABLE game_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_invites_read_participants" ON game_invites;
CREATE POLICY "game_invites_read_participants" ON game_invites
  FOR SELECT USING (auth.uid() = from_user_id OR auth.uid() = to_user_id);

DROP POLICY IF EXISTS "game_invites_insert_sender" ON game_invites;
CREATE POLICY "game_invites_insert_sender" ON game_invites
  FOR INSERT WITH CHECK (auth.uid() = from_user_id);

DROP POLICY IF EXISTS "game_invites_update_participants" ON game_invites;
CREATE POLICY "game_invites_update_participants" ON game_invites
  FOR UPDATE USING (auth.uid() = from_user_id OR auth.uid() = to_user_id);
