-- Make order_number have a default so it's not required on insert
-- The trigger will override with proper format anyway
ALTER TABLE public.orders 
ALTER COLUMN order_number SET DEFAULT '';