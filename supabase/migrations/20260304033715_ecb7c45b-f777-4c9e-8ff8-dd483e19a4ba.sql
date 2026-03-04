
-- ==============================================
-- PART 1: Enhance orders table with fee columns
-- ==============================================
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS platform_fee numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_amount numeric NOT NULL DEFAULT 0;

-- Backfill existing orders: total_amount = price, platform_fee = price * 0.18
UPDATE public.orders SET 
  total_amount = price,
  platform_fee = ROUND(price * 0.18, 2)
WHERE total_amount = 0;

-- ==============================================
-- PART 2: payments_master table
-- ==============================================
CREATE TABLE IF NOT EXISTS public.payments_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  paid_by_user_id uuid NOT NULL,
  payment_amount numeric NOT NULL DEFAULT 0,
  payment_method text,
  transaction_reference text,
  payment_status text NOT NULL DEFAULT 'pending',
  proof_url text,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.payments_master ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage all payments"
ON public.payments_master FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view own payments"
ON public.payments_master FOR SELECT
USING (auth.uid() = paid_by_user_id);

CREATE POLICY "Users can insert own payments"
ON public.payments_master FOR INSERT
WITH CHECK (auth.uid() = paid_by_user_id);

-- ==============================================
-- PART 3: order_activity_logs table
-- ==============================================
CREATE TABLE IF NOT EXISTS public.order_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  action_taken text NOT NULL,
  action_by_user_id uuid NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.order_activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all activity logs"
ON public.order_activity_logs FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert activity logs"
ON public.order_activity_logs FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view logs for their orders"
ON public.order_activity_logs FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.orders 
    WHERE orders.id = order_activity_logs.order_id 
    AND (orders.advocate_id = auth.uid() OR orders.clerk_id = auth.uid())
  )
);

CREATE POLICY "Users can insert logs for their orders"
ON public.order_activity_logs FOR INSERT
WITH CHECK (
  auth.uid() = action_by_user_id AND
  EXISTS (
    SELECT 1 FROM public.orders 
    WHERE orders.id = order_activity_logs.order_id 
    AND (orders.advocate_id = auth.uid() OR orders.clerk_id = auth.uid())
  )
);

-- ==============================================
-- PART 4: Performance indexes
-- ==============================================
CREATE INDEX IF NOT EXISTS idx_orders_advocate_id ON public.orders(advocate_id);
CREATE INDEX IF NOT EXISTS idx_orders_clerk_id ON public.orders(clerk_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments_master(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON public.payments_master(paid_by_user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_order_id ON public.order_activity_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
