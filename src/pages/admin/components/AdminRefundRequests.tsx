import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { RefreshCw, Check, X, Loader2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface RefundRow {
  id: string;
  order_id: string;
  user_id: string;
  reason: string;
  status: string;
  admin_notes: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
  order_number?: string;
  amount?: number;
  order_status?: string;
  advocate_name?: string;
  advocate_phone?: string;
}

export function AdminRefundRequests() {
  const qc = useQueryClient();
  const [action, setAction] = useState<{ type: 'approve' | 'reject' | 'complete'; req: RefundRow } | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: requests, isLoading, refetch } = useQuery({
    queryKey: ['admin-refund-requests'],
    queryFn: async () => {
      const { data: refunds, error } = await supabase
        .from('refund_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (!refunds || refunds.length === 0) return [] as RefundRow[];

      const orderIds = [...new Set(refunds.map((r) => r.order_id))];
      const userIds = [...new Set(refunds.map((r) => r.user_id))];

      const [{ data: orders }, { data: profiles }] = await Promise.all([
        supabase.from('orders').select('id, order_number, price, status').in('id', orderIds),
        supabase.from('profiles').select('user_id, full_name, phone_number').in('user_id', userIds),
      ]);

      return refunds.map((r) => {
        const o = orders?.find((x) => x.id === r.order_id);
        const p = profiles?.find((x) => x.user_id === r.user_id);
        return {
          ...r,
          order_number: o?.order_number,
          amount: o ? Number(o.price) : undefined,
          order_status: o?.status,
          advocate_name: p?.full_name || 'Unknown',
          advocate_phone: p?.phone_number,
        } as RefundRow;
      });
    },
  });

  const pending = requests?.filter((r) => r.status === 'pending') || [];
  const processed = requests?.filter((r) => r.status !== 'pending') || [];

  const submitAction = async () => {
    if (!action) return;
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const me = (await supabase.auth.getUser()).data.user?.id;

      if (action.type === 'approve') {
        const { error: rErr } = await supabase
          .from('refund_requests')
          .update({ status: 'approved', admin_notes: notes || null, processed_by: me, processed_at: now })
          .eq('id', action.req.id);
        if (rErr) throw rErr;
        const { error: oErr } = await supabase
          .from('orders')
          .update({ status: 'refund_approved' as never })
          .eq('id', action.req.order_id);
        if (oErr) throw oErr;
        toast.success('Refund approved');
      } else if (action.type === 'reject') {
        const { error: rErr } = await supabase
          .from('refund_requests')
          .update({ status: 'rejected', admin_notes: notes || null, processed_by: me, processed_at: now })
          .eq('id', action.req.id);
        if (rErr) throw rErr;
        // Restore order to payment_verified so admin can assign clerk
        const { error: oErr } = await supabase
          .from('orders')
          .update({ status: 'payment_verified' as never })
          .eq('id', action.req.order_id);
        if (oErr) throw oErr;
        toast.success('Refund rejected. Order is active again.');
      } else if (action.type === 'complete') {
        const { error: rErr } = await supabase
          .from('refund_requests')
          .update({ status: 'refunded', admin_notes: notes || null, processed_at: now })
          .eq('id', action.req.id);
        if (rErr) throw rErr;
        const { error: oErr } = await supabase
          .from('orders')
          .update({ status: 'refunded' as never })
          .eq('id', action.req.order_id);
        if (oErr) throw oErr;
        toast.success('Marked as refunded');
      }

      setAction(null);
      setNotes('');
      qc.invalidateQueries({ queryKey: ['admin-refund-requests'] });
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pending: 'bg-orange-100 text-orange-800',
      approved: 'bg-emerald-100 text-emerald-800',
      rejected: 'bg-red-100 text-red-800',
      refunded: 'bg-green-100 text-green-800',
    };
    return <Badge className={map[s] || 'bg-muted'}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
  };

  const renderCard = (r: RefundRow) => (
    <Card key={r.id} className="mb-3">
      <CardContent className="pt-4 space-y-2">
        <div className="flex justify-between items-start">
          <div>
            <p className="font-medium font-mono text-sm">{r.order_number || r.order_id.slice(0, 8)}</p>
            <p className="text-xs text-muted-foreground">{format(new Date(r.created_at), 'dd MMM yyyy, hh:mm a')}</p>
          </div>
          {statusBadge(r.status)}
        </div>
        <div className="text-sm space-y-1">
          <div className="flex justify-between"><span className="text-muted-foreground">Advocate</span><span>{r.advocate_name}</span></div>
          {r.advocate_phone && <div className="flex justify-between"><span className="text-muted-foreground">Phone</span><span className="font-mono text-xs">{r.advocate_phone}</span></div>}
          {r.amount !== undefined && <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-medium">₹{r.amount}</span></div>}
        </div>
        <div className="p-2 bg-muted rounded text-sm">
          <p className="text-xs text-muted-foreground mb-1">Reason</p>
          <p>{r.reason}</p>
        </div>
        {r.admin_notes && (
          <div className="p-2 bg-muted/50 rounded text-xs">
            <span className="text-muted-foreground">Admin notes: </span>{r.admin_notes}
          </div>
        )}

        {r.status === 'pending' && (
          <div className="flex gap-2 pt-1">
            <Button size="sm" className="flex-1" onClick={() => { setNotes(''); setAction({ type: 'approve', req: r }); }}>
              <Check className="w-4 h-4 mr-1" />Approve
            </Button>
            <Button size="sm" variant="outline" className="flex-1" onClick={() => { setNotes(''); setAction({ type: 'reject', req: r }); }}>
              <X className="w-4 h-4 mr-1" />Reject
            </Button>
          </div>
        )}
        {r.status === 'approved' && (
          <Button size="sm" variant="outline" className="w-full" onClick={() => { setNotes(''); setAction({ type: 'complete', req: r }); }}>
            <Check className="w-4 h-4 mr-1" />Mark as Refunded
          </Button>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <RefreshCw className="w-5 h-5" />
            Refund Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : (
            <Tabs defaultValue="pending" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
                <TabsTrigger value="processed">Processed ({processed.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="pending" className="mt-4">
                {pending.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8 flex flex-col items-center gap-2">
                    <FileText className="w-8 h-8 opacity-50" />
                    No pending refund requests
                  </p>
                ) : pending.map(renderCard)}
              </TabsContent>
              <TabsContent value="processed" className="mt-4">
                {processed.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No processed requests</p>
                ) : processed.map(renderCard)}
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!action} onOpenChange={(o) => { if (!o) { setAction(null); setNotes(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action?.type === 'approve' && 'Approve Refund'}
              {action?.type === 'reject' && 'Reject Refund'}
              {action?.type === 'complete' && 'Mark as Refunded'}
            </DialogTitle>
            <DialogDescription>
              {action?.type === 'approve' && 'Order will move to Refund Approved. Process the manual refund, then mark as Refunded.'}
              {action?.type === 'reject' && 'The order will be unlocked and become active again for clerk assignment.'}
              {action?.type === 'complete' && 'Confirm that the manual refund has been completed. Order will be closed.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-notes">Notes (optional)</Label>
            <Textarea id="admin-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Internal notes..." />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setAction(null); setNotes(''); }} disabled={submitting}>Cancel</Button>
            <Button
              variant={action?.type === 'reject' ? 'destructive' : 'default'}
              onClick={submitAction}
              disabled={submitting}
            >
              {submitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</> : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
