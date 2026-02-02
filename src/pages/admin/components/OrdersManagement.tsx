import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserPlus, Clock, CheckCircle, AlertCircle, Eye, FileText, CreditCard } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';
import { AdminOrderDetailsDialog } from './AdminOrderDetailsDialog';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  court: { name: string } | null;
  work_type: { name: string } | null;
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

  const verifiedClerks = clerks.filter(c => c.verification_status === 'verified');

  const assignClerk = async (orderId: string) => {
    const clerkId = selectedClerk[orderId];
    if (!clerkId) {
      toast.error('Please select a clerk first');
      return;
    }

    setLoading(orderId);
    try {
      const { error } = await supabase
        .from('orders')
        .update({
          clerk_id: clerkId,
          status: 'assigned' as OrderStatus,
          assigned_at: new Date().toISOString()
        })
        .eq('id', orderId);

      if (error) throw error;

      toast.success('Clerk assigned successfully');
      onRefresh();
    } catch (error) {
      toast.error('Failed to assign clerk');
    } finally {
      setLoading(null);
    }
  };

  const getStatusBadge = (status: OrderStatus, isUrgent: boolean, hasPaymentProof?: boolean) => {
    const badges = [];
    
    if (isUrgent) {
      badges.push(
        <Badge key="urgent" variant="destructive" className="mr-1">
          Urgent
        </Badge>
      );
    }

    const statusConfig: Record<OrderStatus, { class: string; label: string }> = {
      pending: { class: 'bg-amber-500', label: 'Pending' },
      assigned: { class: 'bg-blue-500', label: 'Assigned' },
      in_process: { class: 'bg-purple-500', label: 'In Process' },
      proof_uploaded: { class: 'bg-cyan-500', label: 'Proof Uploaded' },
      completed: { class: 'bg-green-500', label: 'Completed' },
      payment_initiated: { class: 'bg-orange-500', label: 'Payment Initiated' },
      payment_received: { class: 'bg-emerald-500', label: 'Payment Received' }
    };

    const config = statusConfig[status];
    badges.push(
      <Badge key="status" className={config.class}>
        {config.label}
      </Badge>
    );

    return <div className="flex flex-wrap gap-1">{badges}</div>;
  };

  const getActionIndicator = (order: Order) => {
    if (order.status === 'payment_initiated') {
      return (
        <div className="flex items-center gap-1 text-xs text-orange-600 mt-1">
          <CreditCard className="w-3 h-3" />
          <span>Payment verification needed</span>
        </div>
      );
    }
    if (order.status === 'payment_received' && !order.clerk_payment_received) {
      return (
        <div className="flex items-center gap-1 text-xs text-blue-600 mt-1">
          <FileText className="w-3 h-3" />
          <span>Mark clerk payment</span>
        </div>
      );
    }
    return null;
  };

  const openDetails = (order: Order) => {
    setSelectedOrder(order);
    setDetailsOpen(true);
  };

  const renderOrderCard = (order: Order) => (
    <Card key={order.id} className="mb-3">
      <CardContent className="pt-4">
        <div className="flex justify-between items-start mb-2">
          <div>
            <h4 className="font-medium">{order.order_number}</h4>
            <p className="text-sm text-muted-foreground">
              {order.work_type?.name} • {order.court?.name}
            </p>
            {getActionIndicator(order)}
          </div>
          {getStatusBadge(order.status, order.is_urgent)}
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

        {order.status === 'pending' && (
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
              onClick={() => assignClerk(order.id)}
              disabled={loading === order.id || !selectedClerk[order.id]}
            >
              <UserPlus className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* View Details Button for all orders with proofs or needing action */}
        {['proof_uploaded', 'payment_initiated', 'payment_received', 'completed'].includes(order.status) && (
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => openDetails(order)}
          >
            <Eye className="w-4 h-4 mr-2" />
            View Details & Proofs
          </Button>
        )}
      </CardContent>
    </Card>
  );

  const pendingOrders = orders.filter(o => o.status === 'pending');
  const activeOrders = orders.filter(o => ['assigned', 'in_process', 'proof_uploaded', 'payment_initiated'].includes(o.status));
  const completedOrders = orders.filter(o => ['payment_received'].includes(o.status));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Orders Management</CardTitle>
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
                <p className="text-center text-muted-foreground py-8">
                  No pending orders
                </p>
              ) : (
                pendingOrders.map(renderOrderCard)
              )}
            </TabsContent>

            <TabsContent value="active" className="mt-4">
              {activeOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No active orders
                </p>
              ) : (
                activeOrders.map(renderOrderCard)
              )}
            </TabsContent>

            <TabsContent value="completed" className="mt-4">
              {completedOrders.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No completed orders
                </p>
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
    </div>
  );
}
