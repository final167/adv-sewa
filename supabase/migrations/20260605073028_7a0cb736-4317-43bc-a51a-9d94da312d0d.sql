CREATE OR REPLACE FUNCTION public.ensure_profile_for_current_user(
  p_full_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_contact_number text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_phone text;
  v_name text;
  v_email text;
  v_contact text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_phone := COALESCE(
    NULLIF(auth.jwt() ->> 'phone', ''),
    NULLIF(auth.jwt() -> 'user_metadata' ->> 'phone_number', ''),
    NULLIF(p_contact_number, ''),
    'profile-' || replace(v_user_id::text, '-', '')
  );
  v_name := NULLIF(COALESCE(p_full_name, auth.jwt() -> 'user_metadata' ->> 'full_name'), '');
  v_email := NULLIF(COALESCE(p_email, auth.jwt() ->> 'email', auth.jwt() -> 'user_metadata' ->> 'email'), '');
  v_contact := NULLIF(p_contact_number, '');

  INSERT INTO public.profiles (user_id, phone_number, full_name, email, contact_number)
  VALUES (v_user_id, v_phone, v_name, v_email, v_contact)
  ON CONFLICT (user_id) DO UPDATE
  SET
    phone_number = COALESCE(NULLIF(public.profiles.phone_number, ''), EXCLUDED.phone_number),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    contact_number = COALESCE(NULLIF(public.profiles.contact_number, ''), EXCLUDED.contact_number)
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile_for_current_user(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ensure_profile_for_current_user(text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile_for_current_user(text, text, text) TO authenticated;