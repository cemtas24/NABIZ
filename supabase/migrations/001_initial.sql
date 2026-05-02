-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================
-- USERS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone TEXT UNIQUE NOT NULL,
  username TEXT,
  avatar_url TEXT,
  city TEXT,
  age_group TEXT CHECK (age_group IN ('18-24', '25-34', '35-44', '45+')),
  streak INTEGER DEFAULT 0,
  total_points INTEGER DEFAULT 0,
  last_active TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- NEWS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS news (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  summary TEXT,
  content TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ekonomi', 'spor', 'gundem', 'dunya', 'teknoloji', 'siyaset')),
  image_url TEXT,
  is_breaking BOOLEAN DEFAULT FALSE,
  reader_count INTEGER DEFAULT 0,
  published_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- VOTES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  news_id UUID NOT NULL REFERENCES news(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option TEXT NOT NULL CHECK (option IN ('a', 'b')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(news_id, user_id)
);

-- =============================================
-- PULSE QUESTIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS pulse_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  category TEXT NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- PULSE ANSWERS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS pulse_answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question_id UUID NOT NULL REFERENCES pulse_questions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (answer IN ('a', 'b', 'c')),
  city TEXT,
  age_group TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(question_id, user_id)
);

-- =============================================
-- PREDICTIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  correct_answer TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- PREDICTION ANSWERS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS prediction_answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prediction_id UUID NOT NULL REFERENCES predictions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (answer IN ('a', 'b', 'c')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(prediction_id, user_id)
);

-- =============================================
-- QUIZ QUESTIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS quiz_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct TEXT NOT NULL CHECK (correct IN ('a', 'b', 'c', 'd')),
  news_id UUID REFERENCES news(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  order_num INTEGER NOT NULL CHECK (order_num BETWEEN 1 AND 5)
);

-- =============================================
-- QUIZ ANSWERS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS quiz_answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL,
  date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- WORDLE GAMES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS wordle_games (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  word TEXT NOT NULL CHECK (LENGTH(word) = 5),
  date DATE UNIQUE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- WORDLE RESULTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS wordle_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  attempts INTEGER NOT NULL,
  solved BOOLEAN NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, date)
);

-- =============================================
-- CONTACTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS contacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, friend_id)
);

-- =============================================
-- USER POINTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS user_points (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('quiz', 'wordle', 'prediction', 'vote', 'daily_login', 'pulse', 'streak_bonus')),
  points INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- SPONSORS TABLE (for sponsor content)
-- =============================================
CREATE TABLE IF NOT EXISTS sponsors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  brand_name TEXT NOT NULL,
  logo_url TEXT,
  title TEXT NOT NULL,
  description TEXT,
  url TEXT,
  placement TEXT NOT NULL CHECK (placement IN ('news_feed', 'wordle', 'nabiz', 'quiz')),
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- INDEXES
-- =============================================
CREATE INDEX IF NOT EXISTS idx_news_category ON news(category);
CREATE INDEX IF NOT EXISTS idx_news_is_breaking ON news(is_breaking);
CREATE INDEX IF NOT EXISTS idx_news_published_at ON news(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_news_id ON votes(news_id);
CREATE INDEX IF NOT EXISTS idx_pulse_answers_question_id ON pulse_answers(question_id);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_date ON quiz_questions(date);
CREATE INDEX IF NOT EXISTS idx_user_points_user_id ON user_points(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_user_id ON contacts(user_id);

-- =============================================
-- ROW LEVEL SECURITY
-- =============================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE news ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pulse_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pulse_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE prediction_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE wordle_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE wordle_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsors ENABLE ROW LEVEL SECURITY;

-- Users: anyone can read, only self can update
CREATE POLICY "Users are publicly readable" ON users FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON users FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON users FOR INSERT WITH CHECK (auth.uid() = id);

-- News: public read
CREATE POLICY "News is publicly readable" ON news FOR SELECT USING (true);
CREATE POLICY "Authenticated users can insert news" ON news FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Authenticated users can update news" ON news FOR UPDATE USING (auth.role() = 'authenticated');

-- Votes: public read, authenticated write
CREATE POLICY "Votes are publicly readable" ON votes FOR SELECT USING (true);
CREATE POLICY "Authenticated users can vote" ON votes FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Pulse questions: public read
CREATE POLICY "Pulse questions are publicly readable" ON pulse_questions FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create pulse questions" ON pulse_questions FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Pulse answers: public read, own write
CREATE POLICY "Pulse answers are publicly readable" ON pulse_answers FOR SELECT USING (true);
CREATE POLICY "Authenticated users can answer pulse" ON pulse_answers FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Predictions: public read
CREATE POLICY "Predictions are publicly readable" ON predictions FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create predictions" ON predictions FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Authenticated users can update predictions" ON predictions FOR UPDATE USING (auth.role() = 'authenticated');

-- Prediction answers
CREATE POLICY "Prediction answers are publicly readable" ON prediction_answers FOR SELECT USING (true);
CREATE POLICY "Authenticated users can answer predictions" ON prediction_answers FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Quiz questions: public read
CREATE POLICY "Quiz questions are publicly readable" ON quiz_questions FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create quiz questions" ON quiz_questions FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Quiz answers
CREATE POLICY "Quiz answers are publicly readable" ON quiz_answers FOR SELECT USING (true);
CREATE POLICY "Authenticated users can submit quiz answers" ON quiz_answers FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Wordle games: public read
CREATE POLICY "Wordle games are publicly readable" ON wordle_games FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create wordle games" ON wordle_games FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Wordle results
CREATE POLICY "Wordle results are publicly readable" ON wordle_results FOR SELECT USING (true);
CREATE POLICY "Authenticated users can save wordle results" ON wordle_results FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Contacts
CREATE POLICY "Users can read own contacts" ON contacts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can add contacts" ON contacts FOR INSERT WITH CHECK (auth.uid() = user_id);

-- User points
CREATE POLICY "User points are publicly readable" ON user_points FOR SELECT USING (true);
CREATE POLICY "System can insert points" ON user_points FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Sponsors: public read
CREATE POLICY "Sponsors are publicly readable" ON sponsors FOR SELECT USING (true);

-- =============================================
-- FUNCTIONS
-- =============================================

-- Function to find users by hashed phone numbers
CREATE OR REPLACE FUNCTION find_users_by_phone_hashes(hashes TEXT[])
RETURNS TABLE(id UUID, username TEXT, avatar_url TEXT, phone_hash TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.username, u.avatar_url, encode(digest(u.phone, 'sha256'), 'hex')
  FROM users u
  WHERE encode(digest(u.phone, 'sha256'), 'hex') = ANY(hashes);
END;
$$;

-- Function to increment reader count
CREATE OR REPLACE FUNCTION increment_reader_count(news_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE news SET reader_count = reader_count + 1 WHERE id = news_id;
END;
$$;

-- Function to decrement reader count
CREATE OR REPLACE FUNCTION decrement_reader_count(news_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE news SET reader_count = GREATEST(0, reader_count - 1) WHERE id = news_id;
END;
$$;

-- Function to add points to user
CREATE OR REPLACE FUNCTION add_user_points(p_user_id UUID, p_action TEXT, p_points INTEGER)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO user_points (user_id, action, points) VALUES (p_user_id, p_action, p_points);
  UPDATE users SET total_points = total_points + p_points WHERE id = p_user_id;
END;
$$;

-- =============================================
-- SAMPLE DATA
-- =============================================

-- Sample wordle word for today
INSERT INTO wordle_games (word, date) VALUES
  ('KALEM', CURRENT_DATE),
  ('BULUT', CURRENT_DATE + 1),
  ('DENIZ', CURRENT_DATE + 2)
ON CONFLICT (date) DO NOTHING;

-- Sample pulse questions
INSERT INTO pulse_questions (question, option_a, option_b, option_c, category, active, expires_at)
VALUES
  ('Türkiye ekonomisi hakkında ne düşünüyorsunuz?', 'İyileşiyor', 'Aynı kalıyor', 'Kötüleşiyor', 'ekonomi', true, NOW() + INTERVAL '24 hours'),
  ('Yapay zeka iş hayatını nasıl etkileyecek?', 'Olumlu', 'Olumsuz', 'Belirsiz', 'teknoloji', true, NOW() + INTERVAL '24 hours'),
  ('Bu yaz tatile gitmeyi planlıyor musunuz?', 'Evet, yurt içi', 'Evet, yurt dışı', 'Hayır', 'gundem', true, NOW() + INTERVAL '24 hours')
ON CONFLICT DO NOTHING;

-- Sample predictions
INSERT INTO predictions (question, option_a, option_b, option_c, expires_at)
VALUES
  ('Dolar bu ay 35 TL''yi geçer mi?', 'Geçer', 'Geçmez', 'Zaten geçti', NOW() + INTERVAL '7 days'),
  ('BIST 100 bu ay 10.000 puanı geçer mi?', 'Geçer', 'Geçmez', 'Zaten geçti', NOW() + INTERVAL '14 days'),
  ('Süper Lig şampiyonu kim olur?', 'Galatasaray', 'Fenerbahçe', 'Beşiktaş', NOW() + INTERVAL '30 days')
ON CONFLICT DO NOTHING;
