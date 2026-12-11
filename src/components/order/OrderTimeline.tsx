import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import { format } from 'date-fns';

const STEPS = [
  { label: 'Order placed' },
  { label: 'Payment verified' },
  { label: 'Clerk assigned' },
  { label: 'Work in progress' },
  { label: 'Work completed' },
  { label: 'Order closed' },
];

// How far the order has got, by status (index into STEPS)
function reachedStep(status: string): number {
  switch (status) {
    case 'payment_verified': case 'clerk_not_assigned': return 1;
    case 'clerk_assigned': case 'assigned': return 2;
    case 'work_in_progress': case 'work_delayed': case 'in_process': case 'proof_uploaded': return 3;
    case 'work_completed': case 'under_review': case 'completed': return 4;
    case 'order_closed': case 'payment_initiated': case 'payment_received': return 5;
    default: return 0;
  }
}

interface OrderTimelineProps {
  status: string;
  createdAt?: string | null;
  assignedAt?: string | null;
  completedAt?: string | null;
}

export function OrderTimeline({ status, createdAt, assignedAt, completedAt }: OrderTimelineProps) {
  const stopped = status === 'order_cancelled' || status === 'payment_failed' || status.startsWith('refund') || status === 'refunded';
  const reached = reachedStep(status);
  const dates: (string | null | undefined)[] = [createdAt, null, assignedAt, null, completedAt, null];

  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm font-semibold mb-3">Progress</p>
      <ol className="space-y-0">
        {STEPS.map((step, i) => {
          const done = i <= reached && !(stopped && i > 0);
          const current = i === reached && !stopped && i < STEPS.length - 1;
          const when = dates[i];
          return (
            <li key={step.label} className="flex gap-3">
              <div className="flex flex-col items-center">
                {done ? (
                  <CheckCircle2 className={`w-5 h-5 ${current ? 'text-primary' : 'text-green-600'}`} />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground/40" />
                )}
                {i < STEPS.length - 1 && (
                  <div className={`w-px flex-1 min-h-[18px] ${i < reached && !stopped ? 'bg-green-600/60' : 'bg-border'}`} />
                )}
              </div>
              <div className="pb-3 -mt-0.5">
                <p className={`text-sm ${done ? 'font-medium' : 'text-muted-foreground'}`}>
                  {step.label}
                  {current && <span className="ml-2 text-xs text-primary">Now</span>}
                </p>
                {done && when && (
                  <p className="text-xs text-muted-foreground">{format(new Date(when), 'dd MMM yyyy, h:mm a')}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {stopped && (
        <p className="text-xs text-destructive flex items-center gap-1 mt-1">
          <XCircle className="w-3.5 h-3.5" />
          {status === 'payment_failed' ? 'Payment could not be verified. Please upload a valid proof.'
            : status === 'order_cancelled' ? 'This order was cancelled.'
            : 'This order has a refund request.'}
        </p>
      )}
    </div>
  );
}
