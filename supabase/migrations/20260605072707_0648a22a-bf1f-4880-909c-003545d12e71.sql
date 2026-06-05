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

  v_phone := COALESCE(NULLIF(auth.jwt() ->> 'phone', ''), NULLIF(auth.jwt() -> 'user_metadata' ->> 'phone_number', ''), NULLIF(p_contact_number, ''), '0000000000');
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

GRANT EXECUTE ON FUNCTION public.ensure_profile_for_current_user(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_user(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_data jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (p_user_id, p_type, p_title, p_message, COALESCE(p_data, '{}'::jsonb));
END;
$$;

GRANT EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_admins(
  p_type text,
  p_title text,
  p_message text,
  p_data jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data)
  SELECT ur.user_id, p_type, p_title, p_message, COALESCE(p_data, '{}'::jsonb)
  FROM public.user_roles ur
  WHERE ur.role = 'admin'::app_role;
END;
$$;

GRANT EXECUTE ON FUNCTION public.notify_admins(text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_admins(text, text, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_order_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_label text;
  v_data jsonb;
BEGIN
  v_order_label := COALESCE(NEW.order_number, NEW.id::text);
  v_data := jsonb_build_object('order_id', NEW.id, 'order_number', v_order_label, 'status', NEW.status);

  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_admins('order_submitted', 'New Order Received', 'A new order is waiting for review.', v_data);
    PERFORM public.notify_user(NEW.advocate_id, 'order_submitted', 'Order Submitted', 'Your order has been submitted successfully.', v_data);
    RETURN NEW;
  END IF;

  IF NEW.clerk_id IS DISTINCT FROM OLD.clerk_id THEN
    IF OLD.clerk_id IS NOT NULL THEN
      PERFORM public.notify_user(OLD.clerk_id, 'task_reassigned', 'Task Reassigned', 'This task has been reassigned.', v_data);
    END IF;
    IF NEW.clerk_id IS NOT NULL THEN
      PERFORM public.notify_user(NEW.clerk_id, 'new_task_assigned', 'New Task Assigned', 'A new task has been assigned to you.', v_data);
      PERFORM public.notify_user(NEW.advocate_id, 'clerk_assigned', 'Clerk Assigned', 'A clerk has been assigned to your order.', v_data);
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    CASE NEW.status
      WHEN 'payment_verified'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'payment_verified', 'Payment Accepted', 'Your payment has been verified. Your order is active now.', v_data);
      WHEN 'payment_failed'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'payment_failed', 'Payment Needs Attention', 'Your payment proof could not be verified. Please upload a valid proof again.', v_data);
      WHEN 'clerk_assigned'::order_status THEN
        IF NEW.clerk_id IS NOT NULL AND NEW.clerk_id IS NOT DISTINCT FROM OLD.clerk_id THEN
          PERFORM public.notify_user(NEW.clerk_id, 'new_task_assigned', 'New Task Assigned', 'A task has been assigned to you.', v_data);
          PERFORM public.notify_user(NEW.advocate_id, 'clerk_assigned', 'Clerk Assigned', 'A clerk has been assigned to your order.', v_data);
        END IF;
      WHEN 'work_in_progress'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'order_updated', 'Order Updated', 'Work has started on your order.', v_data);
      WHEN 'work_completed'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'order_completed', 'Order Completed', 'Work proof has been uploaded for your review.', v_data);
        PERFORM public.notify_admins('order_completed', 'Order Completed', 'A clerk has completed an order.', v_data);
      WHEN 'under_review'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'order_updated', 'Order Under Review', 'Your order is ready for review.', v_data);
      WHEN 'order_closed'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'order_closed', 'Order Closed', 'Your order has been closed.', v_data);
        IF NEW.clerk_id IS NOT NULL THEN
          PERFORM public.notify_user(NEW.clerk_id, 'task_updated', 'Task Closed', 'The assigned task has been closed.', v_data);
        END IF;
        PERFORM public.notify_admins('order_closed', 'Order Closed', 'An order has been closed.', v_data);
      WHEN 'order_cancelled'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'order_cancelled', 'Order Cancelled', 'Your order has been cancelled.', v_data);
        IF NEW.clerk_id IS NOT NULL THEN
          PERFORM public.notify_user(NEW.clerk_id, 'task_updated', 'Task Cancelled', 'An assigned task has been cancelled.', v_data);
        END IF;
        PERFORM public.notify_admins('order_cancelled', 'Order Cancelled', 'An order has been cancelled.', v_data);
      WHEN 'refund_pending'::order_status THEN
        PERFORM public.notify_admins('refund_request_received', 'Refund Request Received', 'A refund request needs review.', v_data);
      WHEN 'refund_approved'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'refund_approved', 'Refund Approved', 'Your refund request has been approved.', v_data);
      WHEN 'refund_rejected'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'refund_rejected', 'Refund Rejected', 'Your refund request was rejected. Your order is active again.', v_data);
      WHEN 'payment_initiated'::order_status THEN
        IF NEW.clerk_id IS NOT NULL THEN
          PERFORM public.notify_user(NEW.clerk_id, 'payment_updated', 'Payment Initiated', 'Your payment has been initiated by Admin.', v_data);
        END IF;
      WHEN 'payment_received'::order_status THEN
        IF NEW.clerk_id IS NOT NULL THEN
          PERFORM public.notify_user(NEW.clerk_id, 'payment_updated', 'Payment Received', 'Your payment has been marked as received.', v_data);
        END IF;
      WHEN 'refunded'::order_status THEN
        PERFORM public.notify_user(NEW.advocate_id, 'refund_completed', 'Refund Completed', 'Your refund has been marked as completed.', v_data);
      ELSE
        IF NEW.clerk_id IS NOT NULL AND NEW.status::text IN ('assigned', 'in_process', 'proof_uploaded', 'completed') THEN
          PERFORM public.notify_user(NEW.clerk_id, 'task_updated', 'Task Updated', 'Your assigned task has been updated.', v_data);
        END IF;
    END CASE;
  END IF;

  IF NEW.clerk_payment_received IS DISTINCT FROM OLD.clerk_payment_received AND NEW.clerk_payment_received = true THEN
    IF NEW.clerk_id IS NOT NULL THEN
      PERFORM public.notify_user(NEW.clerk_id, 'payment_updated', 'Payment Received', 'Admin has marked your payment as received.', v_data);
    END IF;
  END IF;

  IF NEW.admin_payment_proof_url IS DISTINCT FROM OLD.admin_payment_proof_url AND NEW.admin_payment_proof_url IS NOT NULL THEN
    IF NEW.clerk_id IS NOT NULL THEN
      PERFORM public.notify_user(NEW.clerk_id, 'payment_updated', 'Payment Proof Uploaded', 'Admin has uploaded your payment proof.', v_data);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_order_workflow ON public.orders;
CREATE TRIGGER trg_notify_order_workflow
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_workflow();

CREATE OR REPLACE FUNCTION public.notify_refund_request_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_number text;
BEGIN
  SELECT order_number INTO v_order_number FROM public.orders WHERE id = NEW.order_id;
  PERFORM public.notify_admins(
    'refund_request_received',
    'Refund Request Received',
    'A refund request needs review.',
    jsonb_build_object('refund_request_id', NEW.id, 'order_id', NEW.order_id, 'order_number', COALESCE(v_order_number, NEW.order_id::text))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_refund_request_insert ON public.refund_requests;
CREATE TRIGGER trg_notify_refund_request_insert
AFTER INSERT ON public.refund_requests
FOR EACH ROW
EXECUTE FUNCTION public.notify_refund_request_insert();

CREATE OR REPLACE FUNCTION public.notify_order_proof_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_data jsonb;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_data := jsonb_build_object('order_id', NEW.order_id, 'proof_id', NEW.id, 'order_number', v_order.order_number);
  PERFORM public.notify_user(v_order.advocate_id, 'proof_uploaded', 'Proof Uploaded', 'The clerk uploaded work proof for your order.', v_data);
  PERFORM public.notify_admins('proof_uploaded', 'Proof Uploaded', 'A clerk uploaded proof for an order.', v_data);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_order_proof_insert ON public.order_proofs;
CREATE TRIGGER trg_notify_order_proof_insert
AFTER INSERT ON public.order_proofs
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_proof_insert();

CREATE OR REPLACE FUNCTION public.notify_payment_proof_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_number text;
BEGIN
  SELECT order_number INTO v_order_number FROM public.orders WHERE id = NEW.order_id;
  PERFORM public.notify_admins(
    'payment_proof_uploaded',
    'Payment Proof Uploaded',
    'An advocate uploaded payment proof for review.',
    jsonb_build_object('order_id', NEW.order_id, 'proof_id', NEW.id, 'order_number', COALESCE(v_order_number, NEW.order_id::text))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_payment_proof_insert ON public.advocate_payment_proofs;
CREATE TRIGGER trg_notify_payment_proof_insert
AFTER INSERT ON public.advocate_payment_proofs
FOR EACH ROW
EXECUTE FUNCTION public.notify_payment_proof_insert();

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;