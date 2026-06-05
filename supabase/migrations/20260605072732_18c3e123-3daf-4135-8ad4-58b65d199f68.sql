REVOKE ALL ON FUNCTION public.ensure_profile_for_current_user(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ensure_profile_for_current_user(text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile_for_current_user(text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.notify_admins(text, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_admins(text, text, text, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.notify_admins(text, text, text, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.notify_admins(text, text, text, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.notify_order_workflow() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_order_workflow() FROM anon;
REVOKE ALL ON FUNCTION public.notify_refund_request_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_refund_request_insert() FROM anon;
REVOKE ALL ON FUNCTION public.notify_order_proof_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_order_proof_insert() FROM anon;
REVOKE ALL ON FUNCTION public.notify_payment_proof_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_payment_proof_insert() FROM anon;