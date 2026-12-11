import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Copy, Pencil, Phone, Star } from 'lucide-react';
import { toast } from 'sonner';
import { backend } from '@/integrations/firebase/backend';
import { ClerkPaymentDetails } from '@/components/clerk/ClerkPaymentDetails';
import { PAYOUT_READY, clerkPayout, inr } from '@/lib/orderMoney';
import { AdminOrderDetailsDialog } from './AdminOrderDetailsDialog';
import type { DeskOrder } from './OrderDesk';

interface ClerkProfile {
  user_id: string;
  full_name: string | null;
  phone_number: string;
  verification_status: string | null;
}

interface BankRow {
  clerk_id: string;
  account_holder_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  upi_id: string | null;
  qr_image_url: string | null;
}

interface ClerkPayoutsProps {
  clerks: ClerkProfile[];
  orders: DeskOrder[];
  onRefresh: () => void;
}

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Copy is not allowed here. Select the text and copy it.');
  }
};

function CopyLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1 font-mono min-w-0">
        <span className="truncate select-all">{value}</span>
        <Button type="button" size="icon" variant="ghost" className="h-6 w-6 shrink-0" onClick={() => copy(value)}>
          <Copy className="w-3 h-3" />
        </Button>
      </span>
    </div>
  );
}

export function ClerkPayouts({ clerks, orders, onRefresh }: ClerkPayoutsProps) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<DeskOrder | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editClerk, setEditClerk] = useState<ClerkProfile | null>(null);

  const { data: bankRows } = useQuery({
    queryKey: ['admin-clerk-bank'],
    queryFn: async () => {
      const { data, error } = await backend.from('clerk_payment_details').select('*');
      if (error) throw error;
      return (data ?? []) as unknown as BankRow[];
    },
  });

  // Average advocate rating per clerk
  const { data: ratingRows } = useQuery({
    queryKey: ['admin-clerk-ratings'],
    queryFn: async () => {
      const { data, error } = await backend.from('order_ratings').select('clerk_id, rating');
      if (error) throw error;
      return (data ?? []) as unknown as { clerk_id: string; rating: number }[];
    },
  });

  // Live update when a clerk changes their bank details
  useEffect(() => {
    const channel = backend
      .channel('admin-clerk-bank-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clerk_payment_details' }, () => {
        queryClient.invalidateQueries({ queryKey: ['admin-clerk-bank'] });
      })
      .subscribe();
    return () => { backend.removeChannel(channel); };
  }, [queryClient]);

  const summary = useMemo(() => clerks.map(clerk => {
    const mine = orders.filter(o => o.clerk_id === clerk.user_id && PAYOUT_READY.includes(o.status));
    const due = mine.filter(o => !o.clerk_payment_received);
    const paid = mine.filter(o => o.clerk_payment_received);
    return {
      clerk,
      bank: bankRows?.find(b => b.clerk_id === clerk.user_id),
      ratings: (ratingRows ?? []).filter(r => r.clerk_id === clerk.user_id).map(r => Number(r.rating)),
      due,
      dueAmount: due.reduce((s, o) => s + clerkPayout(o), 0),
      paidAmount: paid.reduce((s, o) => s + clerkPayout(o), 0),
    };
  }).sort((a, b) => b.dueAmount - a.dueAmount), [clerks, orders, bankRows, ratingRows]);

  const totalDue = summary.reduce((s, r) => s + r.dueAmount, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Clerk Payouts</CardTitle>
          <p className="text-sm text-muted-foreground">
            Total to pay now: <span className="font-semibold text-foreground">{inr(totalDue)}</span>
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {summary.length === 0 && (
            <p className="text-center text-muted-foreground py-8">No clerks yet.</p>
          )}
          {summary.map(({ clerk, bank, ratings, due, dueAmount, paidAmount }) => (
            <div key={clerk.user_id} className="p-3 rounded-lg border space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="font-medium truncate">{clerk.full_name || 'Unnamed clerk'}</h4>
                  {ratings.length > 0 && (
                    <p className="text-xs flex items-center gap-1 text-amber-600">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {(ratings.reduce((a, r) => a + r, 0) / ratings.length).toFixed(1)} ({ratings.length})
                    </p>
                  )}
                  <a href={`tel:${clerk.phone_number}`} className="text-xs text-muted-foreground flex items-center gap-1">
                    <Phone className="w-3 h-3" />{clerk.phone_number}
                  </a>
                </div>
                <div className="text-right shrink-0">
                  <p className={`font-semibold ${dueAmount > 0 ? 'text-red-600' : 'text-muted-foreground'}`}>
                    {inr(dueAmount)} due
                  </p>
                  <p className="text-xs text-muted-foreground">{inr(paidAmount)} paid so far</p>
                </div>
              </div>

              <div className="rounded-md bg-muted/50 p-2 space-y-1">
                {bank && (bank.account_number || bank.upi_id) ? (
                  <>
                    <CopyLine label="Name" value={bank.account_holder_name} />
                    <CopyLine label="Account" value={bank.account_number} />
                    <CopyLine label="IFSC" value={bank.ifsc_code} />
                    <CopyLine label="UPI" value={bank.upi_id} />
                    {bank.qr_image_url && (
                      <a href={bank.qr_image_url} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                        Open QR code
                      </a>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-amber-700">Clerk has not added bank or UPI details yet.</p>
                )}
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditClerk(clerk)}>
                  <Pencil className="w-3 h-3 mr-1" /> Edit bank details
                </Button>
              </div>

              {due.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium">Orders to pay for ({due.length})</p>
                  {due.map(o => (
                    <div key={o.id} className="flex items-center justify-between gap-2 text-xs p-1.5 rounded border">
                      <div className="min-w-0">
                        <span className="font-mono font-medium">{o.order_number}</span>
                        <span className="text-muted-foreground"> {o.work_type?.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-medium">{inr(clerkPayout(o))}</span>
                        <Button size="sm" variant="outline" className="h-6 px-2 text-xs"
                          onClick={() => { setSelected(o); setDetailsOpen(true); }}>
                          Open
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {due.length === 0 && <Badge variant="secondary">Nothing due</Badge>}
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Amount per order = price minus platform fee. To mark an order as paid, tap Open, pay the clerk, upload the proof and choose "Mark clerk paid".
          </p>
        </CardContent>
      </Card>

      <Dialog open={!!editClerk} onOpenChange={(o) => { if (!o) setEditClerk(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bank details: {editClerk?.full_name || 'Clerk'}</DialogTitle>
          </DialogHeader>
          {editClerk && <ClerkPaymentDetails clerkId={editClerk.user_id} />}
        </DialogContent>
      </Dialog>

      <AdminOrderDetailsDialog order={selected} open={detailsOpen} onOpenChange={setDetailsOpen} onRefresh={onRefresh} />
    </div>
  );
}
