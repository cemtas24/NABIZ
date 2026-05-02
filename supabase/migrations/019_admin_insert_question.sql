-- Panel: soru ekleme RLS/oturum sapmalarına karşı service_role + SECURITY DEFINER (delete ile simetrik).

CREATE OR REPLACE FUNCTION public.admin_insert_question(
  p_text TEXT,
  p_option_a TEXT,
  p_option_b TEXT,
  p_option_c TEXT,
  p_type TEXT,
  p_category TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  nid UUID;
  t TEXT := lower(trim(coalesce(p_type, '')));
  cat TEXT := lower(trim(coalesce(nullif(trim(p_category), ''), 'gundem')));
BEGIN
  IF t NOT IN ('nabiz', 'arena') THEN
    RAISE EXCEPTION 'Geçersiz soru tipi: %', p_type;
  END IF;
  IF t = 'arena' AND trim(coalesce(p_option_c, '')) <> '' THEN
    RAISE EXCEPTION 'Arena sorularında option_c boş olmalı';
  END IF;
  IF cat NOT IN ('gundem', 'ekonomi', 'spor', 'dunya', 'teknoloji', 'siyaset') THEN
    cat := 'gundem';
  END IF;
  INSERT INTO public.questions (text, option_a, option_b, option_c, type, category, is_active)
  VALUES (
    trim(p_text),
    trim(p_option_a),
    trim(p_option_b),
    CASE WHEN t = 'arena' THEN '' ELSE trim(coalesce(p_option_c, '')) END,
    t,
    cat,
    TRUE
  )
  RETURNING id INTO nid;
  RETURN nid;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_insert_question(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_insert_question(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
