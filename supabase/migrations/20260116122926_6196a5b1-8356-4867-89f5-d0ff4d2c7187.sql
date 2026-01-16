-- Create payment_settings table for admin to manage payment details
CREATE TABLE public.payment_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key text UNIQUE NOT NULL,
    setting_value text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;

-- Everyone can view payment settings
CREATE POLICY "Anyone can view payment settings"
ON public.payment_settings
FOR SELECT
USING (true);

-- Only admins can manage payment settings
CREATE POLICY "Admins can manage payment settings"
ON public.payment_settings
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_payment_settings_updated_at
    BEFORE UPDATE ON public.payment_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Add first_order_discount_used to profiles to track discount usage
ALTER TABLE public.profiles
ADD COLUMN first_order_discount_used boolean DEFAULT false;

-- Insert default payment settings
INSERT INTO public.payment_settings (setting_key, setting_value) VALUES
('upi_id', ''),
('bank_name', ''),
('account_number', ''),
('ifsc_code', ''),
('account_holder', ''),
('qr_code_url', ''),
('commission_percent', '18');