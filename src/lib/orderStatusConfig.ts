import { Clock, CreditCard, FileText, CheckCircle2, AlertCircle, UserCheck, Loader2, XCircle, Eye, ShieldCheck, RefreshCw } from 'lucide-react';

export type OrderStatusKey =
  | 'payment_pending'
  | 'payment_verification_pending'
  | 'payment_verified'
  | 'payment_failed'
  | 'clerk_not_assigned'
  | 'clerk_assigned'
  | 'work_in_progress'
  | 'work_delayed'
  | 'work_completed'
  | 'under_review'
  | 'order_closed'
  | 'order_cancelled'
  | 'refund_initiated'
  | 'refund_pending'
  | 'refund_approved'
  | 'refund_rejected'
  | 'refunded'
  // Legacy statuses for backward compatibility
  | 'pending'
  | 'assigned'
  | 'in_process'
  | 'proof_uploaded'
  | 'completed'
  | 'payment_initiated'
  | 'payment_received';

interface StatusInfo {
  label: string;
  message: string;
  badgeClass: string;
  icon: React.ElementType;
  phase: 'payment' | 'work' | 'final' | 'special';
}

export const ORDER_STATUS_CONFIG: Record<OrderStatusKey, StatusInfo> = {
  // PAYMENT PHASE
  payment_pending: {
    label: 'Payment Pending',
    message: 'Please complete your payment to proceed.',
    badgeClass: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
    icon: CreditCard,
    phase: 'payment',
  },
  payment_verification_pending: {
    label: 'Verification Pending',
    message: 'Payment submitted. Verification may take 4–8 hours.',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    icon: Clock,
    phase: 'payment',
  },
  payment_verified: {
    label: 'Payment Verified',
    message: 'Payment verified. Your order is being processed.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: ShieldCheck,
    phase: 'payment',
  },
  payment_failed: {
    label: 'Payment Failed',
    message: 'Payment verification failed. Please upload a valid screenshot.',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    icon: XCircle,
    phase: 'payment',
  },

  // WORK PHASE
  clerk_not_assigned: {
    label: 'Processing',
    message: 'Your request is being processed.',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    icon: Loader2,
    phase: 'work',
  },
  clerk_assigned: {
    label: 'Clerk Assigned',
    message: 'A clerk has been assigned to your request.',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    icon: UserCheck,
    phase: 'work',
  },
  work_in_progress: {
    label: 'In Progress',
    message: 'Your work is currently in progress.',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
    icon: FileText,
    phase: 'work',
  },
  work_delayed: {
    label: 'Delayed',
    message: 'Due to court/processing delays, your work is taking longer than expected. No action needed.',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    icon: AlertCircle,
    phase: 'work',
  },
  work_completed: {
    label: 'Work Completed',
    message: 'Work completed. Please review the proof.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: CheckCircle2,
    phase: 'work',
  },

  // FINAL PHASE
  under_review: {
    label: 'Under Review',
    message: 'Please review the completed work.',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300',
    icon: Eye,
    phase: 'final',
  },
  order_closed: {
    label: 'Completed',
    message: 'Order successfully completed.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: CheckCircle2,
    phase: 'final',
  },

  // SPECIAL
  order_cancelled: {
    label: 'Cancelled',
    message: 'This order has been cancelled.',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    icon: XCircle,
    phase: 'special',
  },
  refund_pending: {
    label: 'Refund Pending',
    message: 'Refund request submitted. Awaiting admin review. Clerk assignment is paused.',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    icon: Clock,
    phase: 'special',
  },
  refund_approved: {
    label: 'Refund Approved',
    message: 'Your refund has been approved. It will be processed shortly.',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    icon: CheckCircle2,
    phase: 'special',
  },
  refund_rejected: {
    label: 'Refund Rejected',
    message: 'Refund request was rejected. Order is active again.',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    icon: XCircle,
    phase: 'special',
  },
  refunded: {
    label: 'Refunded',
    message: 'Refund completed. This order is now closed.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: CheckCircle2,
    phase: 'special',
  },
  refund_initiated: {
    label: 'Refund Initiated',
    message: 'Refund will be processed within 24–72 hours.',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    icon: RefreshCw,
    phase: 'special',
  },

  // LEGACY MAPPINGS (backward compatibility)
  pending: {
    label: 'Verification Pending',
    message: 'Payment submitted. Verification may take 4–8 hours.',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    icon: Clock,
    phase: 'payment',
  },
  assigned: {
    label: 'Clerk Assigned',
    message: 'A clerk has been assigned to your request.',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    icon: UserCheck,
    phase: 'work',
  },
  in_process: {
    label: 'In Progress',
    message: 'Your work is currently in progress.',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
    icon: FileText,
    phase: 'work',
  },
  proof_uploaded: {
    label: 'Work Completed',
    message: 'Work completed. Please review the proof.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: CheckCircle2,
    phase: 'work',
  },
  completed: {
    label: 'Completed',
    message: 'Order successfully completed.',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    icon: CheckCircle2,
    phase: 'final',
  },
  payment_initiated: {
    label: 'Payment Initiated',
    message: 'Payment has been initiated.',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    icon: CreditCard,
    phase: 'payment',
  },
  payment_received: {
    label: 'Payment Received',
    message: 'Payment received successfully.',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    icon: CheckCircle2,
    phase: 'final',
  },
};

export function getStatusInfo(status: string): StatusInfo {
  return ORDER_STATUS_CONFIG[status as OrderStatusKey] || {
    label: status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    message: '',
    badgeClass: 'bg-muted text-muted-foreground',
    icon: FileText,
    phase: 'work' as const,
  };
}
