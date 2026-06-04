-- Add contact_number to profiles (for Clerks/Advocates) and orders (per-order advocate contact)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS contact_number TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS contact_number TEXT;

-- Soft validation: 10 digits when present
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_contact_number_format;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_contact_number_format
  CHECK (contact_number IS NULL OR contact_number ~ '^[0-9]{10}$');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_contact_number_format;
ALTER TABLE public.orders ADD CONSTRAINT orders_contact_number_format
  CHECK (contact_number IS NULL OR contact_number ~ '^[0-9]{10}$');