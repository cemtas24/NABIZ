-- Seed: Example "Fikir Duellosu" content and publish flow

DO $$
DECLARE
  v_user_id UUID;
  v_pool_id UUID;
  v_discussion_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM users ORDER BY created_at ASC LIMIT 1;

  IF v_user_id IS NULL THEN
    INSERT INTO users (phone, username, city, age_group, streak, total_points)
    VALUES ('+905550000001', 'arena_kurator', 'Istanbul', '25-34', 1, 100)
    RETURNING id INTO v_user_id;
  END IF;

  INSERT INTO content_pool (
    content_type,
    source,
    payload,
    moderation_status,
    moderation_reason,
    legal_score,
    status,
    created_by,
    published_at
  ) VALUES (
    'discussion',
    'ai',
    jsonb_build_object(
      'title', 'Fikir Duellosu: Sosyal medyada anonim hesaplar tamamen kalkmali mi?',
      'body', 'Kimlik dogrulama zorunlulugu, ifade ozgurlugunu kisitlar mi yoksa dijital siddeti azaltarak toplumsal kaliteyi artirir mi?',
      'category', 'gundem',
      'duel_left_label', 'Kimlik zorunlu olmali',
      'duel_right_label', 'Anonimlik korunmali'
    ),
    'approved',
    'Ornek icerik: yasal uygunluk onayi',
    4,
    'published',
    v_user_id,
    NOW()
  ) RETURNING id INTO v_pool_id;

  INSERT INTO discussions (
    title,
    body,
    category,
    creator_id,
    duel_left_label,
    duel_right_label,
    duel_left_votes,
    duel_right_votes,
    content_pool_id
  ) VALUES (
    'Fikir Duellosu: Sosyal medyada anonim hesaplar tamamen kalkmali mi?',
    'Kimlik dogrulama zorunlulugu, ifade ozgurlugunu kisitlar mi yoksa dijital siddeti azaltarak toplumsal kaliteyi artirir mi?',
    'gundem',
    v_user_id,
    'Kimlik zorunlu olmali',
    'Anonimlik korunmali',
    32,
    27,
    v_pool_id
  ) RETURNING id INTO v_discussion_id;

  INSERT INTO comments (discussion_id, user_id, body)
  VALUES
    (v_discussion_id, v_user_id, 'Gercek kimlik, sorumluluk duygusunu artirir.'),
    (v_discussion_id, v_user_id, 'Anonimlik kalkarsa muhalif goruslerin alani daralabilir.');
END $$;

