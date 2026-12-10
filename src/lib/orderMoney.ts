// Shared status groups and money helpers for the admin screens.

export const AWAITING_PAYMENT_CHECK = ['payment_verification_pending'];
export const AWAITING_CLERK = ['payment_verified', 'clerk_not_assigned'];
export const IN_PROGRESS = ['clerk_assigned', 'work_in_progress', 'work_delayed', 'assigned', 'in_process', 'proof_uploaded'];
export const WORK_DONE_REVIEW = ['work_completed', 'under_review'];
export const CLOSED = ['order_closed', 'completed', 'payment_received'];
export const PAYOUT_READY = ['work_completed', 'under_review', 'order_closed', 'completed', 'payment_received'];
export const PAID_BY_ADVOCATE = [
  'payment_verified', 'clerk_not_assigned', 'clerk_assigned', 'work_in_progress', 'work_delayed',
  'work_completed', 'under_review', 'order_closed',
  'assigned', 'in_process', 'proof_uploaded', 'completed', 'payment_received', 'payment_initiated',
];

type MoneyOrder = { price: number | string | null; platform_fee?: number | string | null };

/**
 * What the clerk is paid for an order.
 * Assumption: advocate price minus the platform fee. If you pay clerks a different
 * amount, change only this function. Every admin screen uses it.
 */
export function clerkPayout(o: MoneyOrder): number {
  return Math.max(0, Number(o.price || 0) - Number(o.platform_fee || 0));
}

export function inr(n: number): string {
  return '₹' + (Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function advocatePaymentLabel(status: string): { label: string; tone: 'ok' | 'wait' | 'bad' | 'none' } {
  if (status === 'payment_pending' || status === 'pending') return { label: 'Not paid', tone: 'none' };
  if (status === 'payment_verification_pending' || status === 'payment_initiated') return { label: 'Verify now', tone: 'wait' };
  if (status === 'payment_failed') return { label: 'Failed', tone: 'bad' };
  if (status === 'order_cancelled') return { label: 'Cancelled', tone: 'none' };
  if (status.startsWith('refund') || status === 'refunded') return { label: 'Refund', tone: 'bad' };
  return { label: 'Verified', tone: 'ok' };
}
