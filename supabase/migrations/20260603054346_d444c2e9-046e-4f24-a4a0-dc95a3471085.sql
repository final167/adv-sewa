-- Refund requests table
CREATE TABLE public.refund_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL,
  user_id UUID NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | refunded
  admin_notes TEXT,
  processed_by UUID,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.refund_requests TO authenticated;
GRANT ALL ON public.refund_requests TO service_role;

ALTER TABLE public.refund_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Advocates can create their own refund requests"
ON public.refund_requests FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND o.advocate_id = auth.uid()
      AND o.clerk_id IS NULL
      AND o.status = 'payment_verified'::public.order_status
  )
);

CREATE POLICY "Users can view their own refund requests"
ON public.refund_requests FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all refund requests"
ON public.refund_requests FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins can update refund requests"
ON public.refund_requests FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TRIGGER refund_requests_updated_at
BEFORE UPDATE ON public.refund_requests
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_refund_requests_order_id ON public.refund_requests(order_id);
CREATE INDEX idx_refund_requests_status ON public.refund_requests(status);

-- DB-level safety: prevent clerk assignment while refund is pending / approved / refunded
CREATE OR REPLACE FUNCTION public.prevent_assign_on_refund()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.clerk_id IS NOT NULL
     AND (OLD.clerk_id IS NULL OR OLD.clerk_id IS DISTINCT FROM NEW.clerk_id)
     AND OLD.status IN ('refund_pending'::order_status, 'refund_approved'::order_status, 'refunded'::order_status)
  THEN
    RAISE EXCEPTION 'Cannot assign clerk: order is in refund workflow';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_assign_on_refund ON public.orders;
CREATE TRIGGER trg_prevent_assign_on_refund
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.prevent_assign_on_refund();