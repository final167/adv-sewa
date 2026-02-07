
-- Part G: Admin payment proof for clerk payments per order
ALTER TABLE public.orders ADD COLUMN admin_payment_proof_url text;

-- Part H: Test table
CREATE TABLE public.lovable_test (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.lovable_test ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all for testing" ON public.lovable_test FOR ALL USING (true);
