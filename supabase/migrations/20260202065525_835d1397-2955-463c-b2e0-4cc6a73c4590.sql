-- Create advocate_payment_proofs table for storing payment screenshots
CREATE TABLE public.advocate_payment_proofs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL,
    file_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add clerk_payment_received column to track when admin marks payment to clerk
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS clerk_payment_received BOOLEAN DEFAULT FALSE;

-- Enable RLS on advocate_payment_proofs
ALTER TABLE public.advocate_payment_proofs ENABLE ROW LEVEL SECURITY;

-- Advocates can upload payment proofs for their own orders
CREATE POLICY "Advocates can upload payment proofs"
ON public.advocate_payment_proofs
FOR INSERT
WITH CHECK (
    auth.uid() = uploaded_by 
    AND EXISTS (
        SELECT 1 FROM orders 
        WHERE orders.id = advocate_payment_proofs.order_id 
        AND orders.advocate_id = auth.uid()
    )
);

-- Advocates can view their own payment proofs
CREATE POLICY "Advocates can view their payment proofs"
ON public.advocate_payment_proofs
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM orders 
        WHERE orders.id = advocate_payment_proofs.order_id 
        AND orders.advocate_id = auth.uid()
    )
);

-- Admins can view all payment proofs
CREATE POLICY "Admins can view all payment proofs"
ON public.advocate_payment_proofs
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create storage bucket for advocate payment proofs
INSERT INTO storage.buckets (id, name, public)
VALUES ('advocate-payments', 'advocate-payments', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for advocate payment proofs bucket
CREATE POLICY "Advocates can upload payment proofs to storage"
ON storage.objects
FOR INSERT
WITH CHECK (
    bucket_id = 'advocate-payments' 
    AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Anyone can view payment proofs"
ON storage.objects
FOR SELECT
USING (bucket_id = 'advocate-payments');

CREATE POLICY "Advocates can update their payment proofs"
ON storage.objects
FOR UPDATE
USING (
    bucket_id = 'advocate-payments' 
    AND auth.uid()::text = (storage.foldername(name))[1]
);