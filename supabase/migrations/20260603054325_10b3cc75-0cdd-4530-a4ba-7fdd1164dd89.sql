-- 1) Add refund-related statuses to order_status enum
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refund_pending';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refund_approved';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refund_rejected';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refunded';