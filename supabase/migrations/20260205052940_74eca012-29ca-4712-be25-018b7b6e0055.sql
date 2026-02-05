-- 1. Clerk Payment Details Table
CREATE TABLE public.clerk_payment_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_id UUID NOT NULL UNIQUE,
    account_holder_name TEXT,
    account_number TEXT,
    ifsc_code TEXT,
    upi_id TEXT,
    qr_image_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.clerk_payment_details ENABLE ROW LEVEL SECURITY;

-- Clerk can manage own payment details
CREATE POLICY "Clerks can view own payment details"
ON public.clerk_payment_details FOR SELECT
USING (auth.uid() = clerk_id);

CREATE POLICY "Clerks can insert own payment details"
ON public.clerk_payment_details FOR INSERT
WITH CHECK (auth.uid() = clerk_id);

CREATE POLICY "Clerks can update own payment details"
ON public.clerk_payment_details FOR UPDATE
USING (auth.uid() = clerk_id);

-- Admins can view and update all clerk payment details
CREATE POLICY "Admins can view all clerk payment details"
ON public.clerk_payment_details FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update all clerk payment details"
ON public.clerk_payment_details FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- 2. Support Ticket Categories Table
CREATE TABLE public.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.ticket_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active categories"
ON public.ticket_categories FOR SELECT
USING (is_active = true OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can manage categories"
ON public.ticket_categories FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- 3. Support Tickets Table
CREATE TABLE public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    category_id UUID REFERENCES public.ticket_categories(id),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'open' NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own tickets"
ON public.support_tickets FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create tickets"
ON public.support_tickets FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all tickets"
ON public.support_tickets FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update all tickets"
ON public.support_tickets FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- 4. Ticket Replies Table
CREATE TABLE public.ticket_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES public.support_tickets(id) ON DELETE CASCADE NOT NULL,
    user_id UUID NOT NULL,
    message TEXT NOT NULL,
    is_admin_reply BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.ticket_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ticket owners can view replies"
ON public.ticket_replies FOR SELECT
USING (EXISTS (
    SELECT 1 FROM public.support_tickets 
    WHERE support_tickets.id = ticket_replies.ticket_id 
    AND support_tickets.user_id = auth.uid()
));

CREATE POLICY "Users can add replies to own tickets"
ON public.ticket_replies FOR INSERT
WITH CHECK (
    auth.uid() = user_id AND 
    EXISTS (SELECT 1 FROM public.support_tickets WHERE support_tickets.id = ticket_replies.ticket_id AND support_tickets.user_id = auth.uid())
);

CREATE POLICY "Admins can view all replies"
ON public.ticket_replies FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can add replies"
ON public.ticket_replies FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 5. Notifications Table
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    data JSONB DEFAULT '{}',
    is_read BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications"
ON public.notifications FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications"
ON public.notifications FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Admins can insert notifications"
ON public.notifications FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- System can also insert notifications (for triggers)
CREATE POLICY "System can insert notifications"
ON public.notifications FOR INSERT
WITH CHECK (true);

-- 6. Clerk Payment History Table
CREATE TABLE public.clerk_payment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_id UUID NOT NULL,
    order_id UUID REFERENCES public.orders(id),
    amount NUMERIC NOT NULL,
    payment_mode TEXT,
    notes TEXT,
    paid_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    created_by UUID NOT NULL
);

ALTER TABLE public.clerk_payment_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clerks can view own payment history"
ON public.clerk_payment_history FOR SELECT
USING (auth.uid() = clerk_id);

CREATE POLICY "Admins can view all payment history"
ON public.clerk_payment_history FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert payment history"
ON public.clerk_payment_history FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 7. Add address column to profiles if not exists
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address TEXT;

-- 8. Add updated_at trigger for new tables
CREATE TRIGGER update_clerk_payment_details_updated_at
BEFORE UPDATE ON public.clerk_payment_details
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_support_tickets_updated_at
BEFORE UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 9. Enable realtime for notifications and tickets
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- 10. Insert default ticket categories
INSERT INTO public.ticket_categories (name) VALUES 
('Payment Issue'),
('Order Problem'),
('Technical Support'),
('Account Related'),
('Other')
ON CONFLICT (name) DO NOTHING;

-- 11. Create storage bucket for clerk QR codes
INSERT INTO storage.buckets (id, name, public) 
VALUES ('clerk-payment-qr', 'clerk-payment-qr', true)
ON CONFLICT (id) DO NOTHING;

-- RLS for clerk-payment-qr bucket
CREATE POLICY "Clerks can upload own QR"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'clerk-payment-qr' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Clerks can update own QR"
ON storage.objects FOR UPDATE
USING (bucket_id = 'clerk-payment-qr' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Clerks can delete own QR"
ON storage.objects FOR DELETE
USING (bucket_id = 'clerk-payment-qr' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Anyone can view clerk QR codes"
ON storage.objects FOR SELECT
USING (bucket_id = 'clerk-payment-qr');