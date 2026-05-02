-- =============================================================================
-- Arena paneli: Giriş OK ama "public.users satırı yok" — TEK SEFERDE ÇÖZÜM
-- Supabase → SQL Editor → New query → BU DOSYANIN TAMAMINI yapıştır → Run
-- =============================================================================
-- A) auth’ta olup public.users’ta olmayan herkes için profil satırı oluşturur
-- B) Yeni auth kayıtları için otomatik tetikleyici kurar
-- C) AŞAĞIDA e-postanı yazıp admin yaparsın (tek satır)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
  v_username TEXT;
BEGIN
  v_phone := COALESCE(NULLIF(trim(NEW.phone), ''), 'auth-' || replace(NEW.id::text, '-', ''));
  v_username := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'username'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'user'
  );

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = NEW.id) THEN
    INSERT INTO public.users (id, phone, username)
    VALUES (NEW.id, v_phone, v_username);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_sync_public ON auth.users;
CREATE TRIGGER on_auth_user_created_sync_public
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

INSERT INTO public.users (id, phone, username)
SELECT
  au.id,
  COALESCE(NULLIF(trim(au.phone), ''), 'auth-' || replace(au.id::text, '-', '')),
  COALESCE(
    NULLIF(split_part(COALESCE(au.email, ''), '@', 1), ''),
    'user'
  )
FROM auth.users au
WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = au.id)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- C) BURAYA panel ile girdiğin e-postayı AYNEN yaz (küçük harf önerilir), Run
-- -----------------------------------------------------------------------------
UPDATE public.users u
SET is_admin = true
FROM auth.users a
WHERE u.id = a.id
  AND lower(a.email) = lower('buraya-eposta@ornek.com');
