import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface RefundRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  userId: string;
  orderNumber: string;
  amount: number;
  onSuccess?: () => void;
}

const REASONS = [
  'Order created by mistake',
  'Wrong work selected',
  'Duplicate order',
  'Other',
];

export function RefundRequestDialog({ open, onOpenChange, orderId, userId, orderNumber, amount, onSuccess }: RefundRequestDialogProps) {
  const [reason, setReason] = useState(REASONS[0]);
  const [otherText, setOtherText] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const reset = () => { setReason(REASONS[0]); setOtherText(''); setConfirming(false); };

  const handleSubmit = async () => {
    const finalReason = reason === 'Other' ? otherText.trim() : reason;
    if (!finalReason) {
      toast.error('Please provide a refund reason');
      return;
    }
    setSubmitting(true);
    try {
      const { error: insErr } = await supabase.from('refund_requests').insert({
        order_id: orderId,
        user_id: userId,
        reason: finalReason,
      });
      if (insErr) throw insErr;

      const { error: updErr } = await supabase
        .from('orders')
        .update({ status: 'refund_pending' as never })
        .eq('id', orderId);
      if (updErr) throw updErr;

      toast.success('Refund request submitted');
      reset();
      onOpenChange(false);
      onSuccess?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to submit refund request';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {!confirming ? (
          <>
            <DialogHeader>
              <DialogTitle>Request Refund</DialogTitle>
              <DialogDescription>
                Order <span className="font-mono">{orderNumber}</span> • ₹{amount}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div>
                <Label className="mb-2 block">Refund Reason *</Label>
                <RadioGroup value={reason} onValueChange={setReason} className="space-y-2">
                  {REASONS.map((r) => (
                    <div key={r} className="flex items-center space-x-2">
                      <RadioGroupItem value={r} id={`reason-${r}`} />
                      <Label htmlFor={`reason-${r}`} className="font-normal cursor-pointer">{r}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              {reason === 'Other' && (
                <div>
                  <Label htmlFor="other-reason" className="mb-2 block">Please specify</Label>
                  <Textarea
                    id="other-reason"
                    value={otherText}
                    onChange={(e) => setOtherText(e.target.value)}
                    placeholder="Briefly describe the reason..."
                    rows={3}
                  />
                </div>
              )}

              <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  Once submitted, your order will be locked and no clerk can be assigned until the admin reviews your request.
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                onClick={() => {
                  const finalReason = reason === 'Other' ? otherText.trim() : reason;
                  if (!finalReason) { toast.error('Please provide a refund reason'); return; }
                  setConfirming(true);
                }}
              >
                Continue
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Confirm Refund Request</DialogTitle>
              <DialogDescription>This action will lock your order until reviewed.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <div className="p-3 bg-muted rounded-lg space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Order</span><span className="font-mono">{orderNumber}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-medium">₹{amount}</span></div>
                <div>
                  <p className="text-muted-foreground mb-1">Reason</p>
                  <p className="font-medium">{reason === 'Other' ? otherText : reason}</p>
                </div>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={submitting}>Back</Button>
              <Button variant="destructive" onClick={handleSubmit} disabled={submitting}>
                {submitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting...</> : 'Confirm Refund Request'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
