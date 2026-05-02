-- E-posta/şifre ile auth.users'a gelen her hesap için public.users satırı (Arena admin bayrağı ayrıca güncellenir)
-- Mevcut auth kullanıcıları için eksik profilleri doldurur (is_admin varsayılan false kalır).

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

-- Eski hesaplar: auth'ta var, public.users'ta yok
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
