CREATE OR REPLACE FUNCTION public.assign_initial_role(p_user_id UUID, p_role public.app_role)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
        RAISE EXCEPTION 'Users may only assign an initial role to themselves';
    END IF;

    IF p_role = 'admin' THEN
        RAISE EXCEPTION 'Admin roles cannot be assigned through initial signup';
    END IF;

    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_user_id) THEN
        RETURN;
    END IF;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, p_role)
    ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assign_initial_role(UUID, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_initial_role(UUID, public.app_role) TO authenticated, service_role;