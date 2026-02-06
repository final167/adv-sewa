-- Add customer care phone setting (if not exists)
INSERT INTO public.payment_settings (setting_key, setting_value)
VALUES ('customer_care_phone', '8745016857')
ON CONFLICT (setting_key) DO NOTHING;