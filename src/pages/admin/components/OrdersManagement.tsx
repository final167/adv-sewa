import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Clock, CheckCircle, AlertCircle, Eye, UserCheck, ShieldCheck, XCircle, Loader2, Image, Download } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { toast } from 'sonner';
import type { Database } from '@/integrations/firebase/types';
import { AdminOrderDetailsDialog } from './AdminOrderDetailsDialog';
import { getStatusInfo } from '@/lib/orderStatusConfig';
import { useQuery } from '@tanstack/react-query';
import { logActivity } from '@/lib/activityLog';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  platform_fee: number;
  total_amount: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
  advocate_name?: string;
  advocate_phone?: string;
  clerk_name?: string;
  clerk_phone?: string;
}

interface Clerk {
  user_id: string;
  full_name: string | null;
  phone_number: string;
  verification_status: string | null;
}

interface OrdersManagementProps {
  orders: Order[];
  clerks: Clerk[];
  onRefresh: () => void;
}

export function OrdersManagement({ orders, clerks, onRefresh }: OrdersManagementProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [selectedClerk, setSelectedClerk] = useState<Record<string, string>>({});
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  
  // Confirmation dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [orderToAssign, setOrderToAssign] = useState<Order | null>(null);
  const [clerkToAssign, setClerkToAssign] = useState<Clerk | null>(null);

  // Payment proof viewer
  const [proofViewerOpen, setProofViewerOpen] = useState(false);
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null);

  const verifiedClerks = clerks.filter(c => c.verification_status === 'verified');

  // Verify payment
  const handleVerifyPayment = async (order: Order) => {
    setLoading(`verify_${order.id}`);
    try {
      const { error } = await backend
        .from('orders')
        .update({ status: 'payment_verified' as never })
        .eq('id', order.id);
      if (error) throw error;
      void logActivity('order_verify', `Order ${order.order_number}: payment verified`, { type: 'order', id: order.id });
      toast.success('Payment verified successfully');
      onRefresh();
    } catch {
      toast.error('Failed to verify payment');
    } finally {
      setLoading(null);
    }
  };

  // Reject payment
  const handleRejectPayment = async (order: Order) => {
    setLoading(`reject_${order.id}`);
    try {
      // Delete existing proofs so advocate can re-upload
      await backend
        .from('advocate_payment_proofs')
        .delete()
        .eq('order_id', order.id);

      const { error } = await backend
        .from('orders')
        .update({ status: 'payment_failed' as never })
        .eq('id', order.id);
      if (error) throw error;
      void logActivity('order_reject', `Order ${order.order_number}: payment rejected`, { type: 'order', id: order.id });
      toast.success('Payment rejected. Advocate can re-upload.');
      onRefresh();
    } catch {
      toast.error('Failed to reject payment');
    } finally {
      setLoading(null);
    }
  };

  // Open confirmation dialog - only for payment_verified orders
  const handleAssignClick = (order: Order) => {
    const clerkId = selectedClerk[order.id];
    if (!clerkId) {
      toast.error('Please select a clerk first');
      return;
    }
    const clerk = verifiedClerks.find(c => c.user_id === clerkId);
    if (!clerk) return;
    
    setOrderToAssign(order);
    setClerkToAssign(clerk);
    setConfirmDialogOpen(true);
  };

  // Confirm and assign clerk
  const confirmAssign = async () => {
    if (!orderToAssign || !clerkToAssign) return;

    setLoading(orderToAssign.id);
    try {
      const { error } = await backend
        .from('orders')
        .update({
          clerk_id: clerkToAssign.user_id,
          status: 'clerk_assigned' as never,
          assigned_at: new Date().toISOString()
        })
        .eq('id', orderToAssign.id);

      if (error) throw error;

      void logActivity('order_assign', `Order ${orderToAssign.order_number}: assigned to ${clerkToAssign.full_name || clerkToAssign.user_id}`, { type: 'order', id: orderToAssign.id });
      toast.success('Clerk assigned successfully');
      setConfirmDialogOpen(false);
      setOrderToAssign(null);
      setClerkToAssign(null);
      setSelectedClerk(prev => ({ ...prev, [orderToAssign.id]: '' }));
      onRefresh();
    } catch (error) {
      toast.error('Failed to assign clerk');
    } finally {
      setLoading(null);
    }
  };

  const getStatusBadge = (status: string, isUrgent: boolean) => {
    const badges = [];
    
    if (isUrgent) {
      badges.push(
        <Badge key="urgent" variant="destructive" className="mr-1">
          Urgent
        </Badge>
      );
    }

    const info = getStatusInfo(status);
    badges.push(
      <Badge key="status" className={info.badgeClass}>
        {info.label}
      </Badge>
    );

    return <div className="flex flex-wrap gap-1">{badges}</div>;
  };

  const openDetails = (order: Order) => {
    setSelectedOrder(order);
    setDetailsOpen(true);
  };

  const renderOrderCard = (order: Order) => {
    const isPaymentVerificationPending = order.status === 'payment_verification_pending' || order.status === 'pending';
    const canAssignClerk = order.status === 'payment_verified';

    return (
      <Card key={order.id} className="mb-3 cursor-pointer hover:shadow-md transition-shadow">
        <CardContent className="pt-4">
          <div className="flex justify-between items-start mb-2">
            <div>
              <h4 className="font-medium">{order.order_number}</h4>
              <p className="text-sm text-muted-foreground">
                {order.work_type?.name} • {order.court?.name}
              </p>
            </div>
            {getStatusBadge(order.status, order.is_urgent)}
          </div>

          {/* Advocate & Clerk Info */}
          <div className="p-3 bg-muted/50 rounded-xl space-y-1.5 mb-3 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Advocate</span>
              <span className="font-medium">{(order.advocate_name || 'Unknown').startsWith('Adv.') ? order.advocate_name : `Adv. ${order.advocate_name || 'Unknown'}`}</span>
            </div>
            {order.advocate_phone && (
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Phone</span>
                <span className="font-mono text-xs">{order.advocate_phone}</span>
              </div>
            )}
            {order.clerk_name && (
              <>
                <div className="flex justify-between items-center pt-1 border-t border-border/50">
                  <span className="text-muted-foreground">Clerk</span>
                  <span className="font-medium">{order.clerk_name} (Clerk)</span>
                </div>
                {order.clerk_phone && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Phone</span>
                    <span className="font-mono text-xs">{order.clerk_phone}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {order.description && (
            <p className="text-sm text-muted-foreground mb-2 line-clamp-2">
              {order.description}
            </p>
          )}

          <div className="flex justify-between items-center text-sm mb-3">
            <span className="text-muted-foreground">
              {new Date(order.created_at).toLocaleDateString()}
            </span>
            <span className="font-medium">₹{order.price}</span>
          </div>

          {/* Payment Verification Actions */}
          {isPaymentVerificationPending && (
            <PaymentVerificationCard 
              order={order} 
              loading={loading}
              onVerify={() => handleVerifyPayment(order)}
              onReject={() => handleRejectPayment(order)}
              onViewProof={(url) => { setViewingProofUrl(url); setProofViewerOpen(true); }}
            />
          )}

          {/* Payment Failed - show re-upload waiting */}
          {order.status === 'payment_failed' && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 rounded-xl mb-2 flex items-center gap-2">
              <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span className="text-xs text-red-700 dark:text-red-300">Payment rejected. Waiting for advocate to re-upload.</span>
            </div>
          )}

          {/* Refund Pending / Approved - lock clerk assignment */}
          {['refund_pending', 'refund_approved'].includes(order.status) && (
            <div className="p-3 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-xl mb-2 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-orange-800 dark:text-orange-200">
                <p className="font-medium mb-0.5">Clerk assignment is locked</p>
                <p>This order is in the refund workflow. Manage it from the Refunds tab.</p>
              </div>
            </div>
          )}

          {/* Clerk Assignment - only for payment_verified */}
          {canAssignClerk && (
            <div className="flex gap-2 mb-2">
              <Select
                value={selectedClerk[order.id] || ''}
                onValueChange={(value) => setSelectedClerk(prev => ({ ...prev, [order.id]: value }))}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select Clerk" />
                </SelectTrigger>
                <SelectContent>
                  {verifiedClerks.length === 0 ? (
                    <SelectItem value="none" disabled>
                      No verified clerks
                    </SelectItem>
                  ) : (
                    verifiedClerks.map(clerk => (
                      <SelectItem key={clerk.user_id} value={clerk.user_id}>
                        {clerk.full_name || clerk.phone_number}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                onClick={() => handleAssignClick(order)}
                disabled={loading === order.id || !selectedClerk[order.id]}
              >
                <UserCheck className="w-4 h-4 mr-1" />
                Assign
              </Button>
            </div>
          )}

          {/* View Details Button - always visible */}
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => openDetails(order)}
          >
            <Eye className="w-4 h-4 mr-2" />
            View Details & Proofs
          </Button>
        </CardContent>
      </Card>
    );
  };

  const pendingOrders = orders.filter(o => ['payment_pending', 'payment_verification_pending', 'pending', 'payment_failed', 'refund_pending', 'refund_approved'].includes(o.status));
  const activeOrders = orders.filter(o => ['payment_verified', 'clerk_not_assigned', 'clerk_assigned', 'work_in_progress', 'work_delayed', 'assigned', 'in_process', 'proof_uploaded', 'work_completed', 'under_review', 'payment_initiated'].includes(o.status));
  const completedOrders = orders.filter(o => ['order_closed', 'payment_received', 'completed', 'order_cancelled', 'refund_initiated', 'refunded', 'refund_rejected'].includes(o.status));

  // Download every order as a CSV file that opens in Excel / Google Sheets
  const exportOrdersCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Order no', 'Date', 'Advocate', 'Advocate phone', 'Court', 'Work type', 'Urgent',
      'Details', 'Price', 'Platform fee', 'Total', 'Status', 'Clerk', 'Clerk phone', 'Clerk paid'];
    const rows = orders.map(o => [
      o.order_number,
      o.created_at ? new Date(o.created_at).toLocaleDateString('en-GB') : '',
      o.advocate_name, o.advocate_phone, o.court?.name, o.work_type?.name,
      o.is_urgent ? 'Yes' : 'No', o.description, o.price, o.platform_fee, o.total_amount,
      getStatusInfo(o.status).label, o.clerk_name, o.clerk_phone, o.clerk_payment_received ? 'Yes' : 'No',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `adv-sewa-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Orders Management</CardTitle>
          <Button size="sm" variant="outline" onClick={exportOrdersCsv} disabled={orders.length === 0}>
            <Download className="w-4 h-4 mr-1" />
            Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="pending" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending" className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Pending ({pendingOrders.length})
              </TabsTrigger>
              <TabsTrigger value="active" className="flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                Active ({activeOrders.length})
              </TabsTrigger>
              <TabsTrigger value="completed" className="flex items-center gap-1">
                <CheckCircle className="w-3 h-3" />
                Done ({completedOrders.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-4">
              {pendingOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No pending orders</p>
              ) : (
                pendingOrders.map(renderOrderCard)
              )}
            </TabsContent>

            <TabsContent value="active" className="mt-4">
              {activeOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No active orders</p>
              ) : (
                activeOrders.map(renderOrderCard)
              )}
            </TabsContent>

            <TabsContent value="completed" className="mt-4">
              {completedOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No completed orders</p>
              ) : (
                completedOrders.map(renderOrderCard)
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Order Details Dialog */}
      <AdminOrderDetailsDialog
        order={selectedOrder}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onRefresh={onRefresh}
      />

      {/* Payment Proof Viewer */}
      <Dialog open={proofViewerOpen} onOpenChange={setProofViewerOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Payment Screenshot</DialogTitle>
          </DialogHeader>
          {viewingProofUrl && (
            <img src={viewingProofUrl} alt="Payment proof" className="w-full max-h-[70vh] object-contain rounded-lg" />
          )}
        </DialogContent>
      </Dialog>

      {/* Clerk Assignment Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="w-5 h-5" />
              Confirm Clerk Assignment
            </DialogTitle>
            <DialogDescription>
              Review the assignment details before confirming
            </DialogDescription>
          </DialogHeader>
          
          {orderToAssign && clerkToAssign && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-muted rounded-lg space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Order</span>
                  <span className="font-medium">{orderToAssign.order_number}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Work Type</span>
                  <span className="font-medium">{orderToAssign.work_type?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Court</span>
                  <span className="font-medium">{orderToAssign.court?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-medium">₹{orderToAssign.price}</span>
                </div>
                {orderToAssign.is_urgent && (
                  <Badge variant="destructive" className="w-fit">Urgent</Badge>
                )}
              </div>
              
              <div className="p-4 border-2 border-primary/50 rounded-lg bg-primary/5">
                <p className="text-sm text-muted-foreground mb-1">Assigning to:</p>
                <p className="font-semibold text-lg">{clerkToAssign.full_name || clerkToAssign.phone_number}</p>
                <p className="text-sm text-muted-foreground">+91 {clerkToAssign.phone_number}</p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => {
                setConfirmDialogOpen(false);
                setOrderToAssign(null);
                setClerkToAssign(null);
              }}
            >
              Cancel
            </Button>
            <Button 
              onClick={confirmAssign}
              disabled={loading === orderToAssign?.id}
            >
              <UserCheck className="w-4 h-4 mr-2" />
              Confirm Assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Sub-component for payment verification inline card
function PaymentVerificationCard({ order, loading, onVerify, onReject, onViewProof }: {
  order: Order;
  loading: string | null;
  onVerify: () => void;
  onReject: () => void;
  onViewProof: (url: string) => void;
}) {
  const { data: paymentProofs } = useQuery({
    queryKey: ['admin-inline-payment-proofs', order.id],
    queryFn: async () => {
      const { data, error } = await backend
        .from('advocate_payment_proofs')
        .select('*')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const hasProofs = paymentProofs && paymentProofs.length > 0;

  return (
    <div className="space-y-2 mb-2">
      {hasProofs ? (
        <>
          <div className="p-2 bg-amber-50 dark:bg-amber-950/20 rounded-xl">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mb-2">Payment Screenshot:</p>
            {paymentProofs.map((proof) => (
              <div key={proof.id} className="flex items-center justify-between p-1.5 bg-white dark:bg-muted rounded-lg mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Image className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" />
                  <span className="text-xs truncate">{proof.file_name}</span>
                </div>
                <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => onViewProof(proof.file_url)}>
                  <Eye className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1 bg-green-600 hover:bg-green-700"
              onClick={onVerify}
              disabled={loading !== null}
            >
              {loading === `verify_${order.id}` ? (
                <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 mr-1" />
              )}
              Verify
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="flex-1"
              onClick={onReject}
              disabled={loading !== null}
            >
              {loading === `reject_${order.id}` ? (
                <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5 mr-1" />
              )}
              Reject
            </Button>
          </div>
        </>
      ) : (
        <div className="p-3 bg-yellow-50 dark:bg-yellow-950/20 rounded-xl flex items-center gap-2">
          <Clock className="w-4 h-4 text-yellow-600 flex-shrink-0" />
          <span className="text-xs text-yellow-700 dark:text-yellow-300">Waiting for payment screenshot</span>
        </div>
      )}
    </div>
  );
}
