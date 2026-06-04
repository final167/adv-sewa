
-- 1. Function + trigger: when a refund request is inserted, move the order to refund_pending
CREATE OR REPLACE FUNCTION public.lock_order_on_refund_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    UPDATE public.orders
       SET status = 'refund_pending'::order_status
     WHERE id = NEW.order_id
       AND status NOT IN (
         'refund_pending'::order_status,
         'refund_approved'::order_status,
         'refund_rejected'::order_status,
         'refunded'::order_status,
         'order_closed'::order_status,
         'order_cancelled'::order_status
       );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lock_order_on_refund_request ON public.refund_requests;
CREATE TRIGGER trg_lock_order_on_refund_request
AFTER INSERT ON public.refund_requests
FOR EACH ROW EXECUTE FUNCTION public.lock_order_on_refund_request();

-- 2. Backfill: any pending refund whose order is not yet locked
UPDATE public.orders o
   SET status = 'refund_pending'::order_status
  FROM public.refund_requests r
 WHERE r.order_id = o.id
   AND r.status = 'pending'
   AND o.status NOT IN (
     'refund_pending'::order_status,
     'refund_approved'::order_status,
     'refund_rejected'::order_status,
     'refunded'::order_status,
     'order_closed'::order_status,
     'order_cancelled'::order_status
   );

-- 3. Tighten assignment-lock trigger: also block when NEW.status is a refund state
CREATE OR REPLACE FUNCTION public.prevent_assign_on_refund()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.clerk_id IS NOT NULL
     AND (OLD.clerk_id IS NULL OR OLD.clerk_id IS DISTINCT FROM NEW.clerk_id)
     AND (
       OLD.status IN ('refund_pending'::order_status, 'refund_approved'::order_status, 'refunded'::order_status)
       OR NEW.status IN ('refund_pending'::order_status, 'refund_approved'::order_status, 'refunded'::order_status)
     )
  THEN
    RAISE EXCEPTION 'Cannot assign clerk: order is in refund workflow';
  END IF;
  RETURN NEW;
END;
$$;
