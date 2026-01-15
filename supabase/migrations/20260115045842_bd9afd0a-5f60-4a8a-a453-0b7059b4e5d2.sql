-- Courts table (Delhi High Court + All Delhi District Courts)
CREATE TABLE public.courts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    court_type TEXT NOT NULL CHECK (court_type IN ('high_court', 'district_court')),
    address TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Work types table (admin managed)
CREATE TABLE public.work_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    normal_price DECIMAL(10,2) NOT NULL DEFAULT 0,
    urgent_price DECIMAL(10,2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Order status enum
CREATE TYPE public.order_status AS ENUM (
    'pending',
    'assigned',
    'in_process',
    'proof_uploaded',
    'completed',
    'payment_initiated',
    'payment_received'
);

-- Orders table (main task/request table)
CREATE TABLE public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT NOT NULL UNIQUE,
    advocate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    clerk_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    court_id UUID NOT NULL REFERENCES public.courts(id),
    work_type_id UUID NOT NULL REFERENCES public.work_types(id),
    description TEXT,
    instructions TEXT,
    is_urgent BOOLEAN NOT NULL DEFAULT false,
    price DECIMAL(10,2) NOT NULL DEFAULT 0,
    commission DECIMAL(10,2) NOT NULL DEFAULT 0,
    status order_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    assigned_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Order proofs table (clerk uploads)
CREATE TABLE public.order_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT,
    notes TEXT,
    uploaded_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Clerk verification status
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS clerk_id_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS enrollment_number TEXT;

-- Enable RLS on all tables
ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_proofs ENABLE ROW LEVEL SECURITY;

-- Courts: Everyone can read active courts
CREATE POLICY "Anyone can view active courts"
ON public.courts FOR SELECT
TO authenticated
USING (is_active = true);

-- Courts: Only admin can manage
CREATE POLICY "Admins can manage courts"
ON public.courts FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Work types: Everyone can read active work types
CREATE POLICY "Anyone can view active work types"
ON public.work_types FOR SELECT
TO authenticated
USING (is_active = true);

-- Work types: Only admin can manage
CREATE POLICY "Admins can manage work types"
ON public.work_types FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Orders: Advocates can view their own orders
CREATE POLICY "Advocates can view their orders"
ON public.orders FOR SELECT
TO authenticated
USING (auth.uid() = advocate_id);

-- Orders: Clerks can view assigned orders
CREATE POLICY "Clerks can view assigned orders"
ON public.orders FOR SELECT
TO authenticated
USING (auth.uid() = clerk_id);

-- Orders: Admins can view all orders
CREATE POLICY "Admins can view all orders"
ON public.orders FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Orders: Advocates can create orders
CREATE POLICY "Advocates can create orders"
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = advocate_id AND 
    public.has_role(auth.uid(), 'advocate')
);

-- Orders: Clerks can update assigned orders
CREATE POLICY "Clerks can update assigned orders"
ON public.orders FOR UPDATE
TO authenticated
USING (auth.uid() = clerk_id);

-- Orders: Admins can update all orders
CREATE POLICY "Admins can update all orders"
ON public.orders FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Order proofs: Related users can view
CREATE POLICY "Users can view order proofs"
ON public.order_proofs FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders 
        WHERE orders.id = order_proofs.order_id 
        AND (orders.advocate_id = auth.uid() OR orders.clerk_id = auth.uid())
    ) OR public.has_role(auth.uid(), 'admin')
);

-- Order proofs: Clerks can upload
CREATE POLICY "Clerks can upload proofs"
ON public.order_proofs FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = uploaded_by AND
    EXISTS (
        SELECT 1 FROM public.orders 
        WHERE orders.id = order_proofs.order_id 
        AND orders.clerk_id = auth.uid()
    )
);

-- Trigger for orders updated_at
CREATE TRIGGER update_orders_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger for work_types updated_at
CREATE TRIGGER update_work_types_updated_at
BEFORE UPDATE ON public.work_types
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Function to generate order number
CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TRIGGER AS $$
BEGIN
    NEW.order_number := 'ADV' || TO_CHAR(NOW(), 'YYYYMMDD') || LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER set_order_number
BEFORE INSERT ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.generate_order_number();

-- Insert Delhi courts data
INSERT INTO public.courts (name, code, court_type, address) VALUES
('Delhi High Court', 'DHC', 'high_court', 'Sher Shah Road, New Delhi'),
('Saket District Court', 'SDC', 'district_court', 'Saket, New Delhi'),
('Patiala House Court', 'PHC', 'district_court', 'Patiala House, New Delhi'),
('Tis Hazari Court', 'THC', 'district_court', 'Tis Hazari, Delhi'),
('Karkardooma Court', 'KDC', 'district_court', 'Karkardooma, Delhi'),
('Rohini Court', 'RHC', 'district_court', 'Rohini, Delhi'),
('Dwarka Court', 'DWC', 'district_court', 'Dwarka, New Delhi');

-- Insert sample work types
INSERT INTO public.work_types (name, description, normal_price, urgent_price) VALUES
('Filing', 'Document filing in court', 200, 400),
('Certified Copy', 'Obtain certified copy of orders/judgments', 300, 500),
('Caveat Filing', 'File caveat petition', 500, 800),
('Vakalatnama Filing', 'File vakalatnama', 150, 300),
('Date Checking', 'Check next date of hearing', 100, 200),
('Order Collection', 'Collect court orders', 250, 450),
('Affidavit Filing', 'File affidavit in court', 350, 600);