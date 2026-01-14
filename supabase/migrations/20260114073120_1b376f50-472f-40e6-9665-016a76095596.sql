-- Function to assign initial role (for first-time users)
-- This bypasses RLS for initial setup only
CREATE OR REPLACE FUNCTION public.assign_initial_role(p_user_id UUID, p_role app_role)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Only insert if no role exists for this user
    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, p_role)
    ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;