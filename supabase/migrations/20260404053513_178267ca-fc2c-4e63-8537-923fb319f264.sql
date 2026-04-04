
-- Add new enum values to order_status
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'payment_verification_pending';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'payment_verified';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'payment_failed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'clerk_not_assigned';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'clerk_assigned';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'work_in_progress';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'work_delayed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'work_completed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'under_review';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'order_closed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'order_cancelled';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refund_initiated';
