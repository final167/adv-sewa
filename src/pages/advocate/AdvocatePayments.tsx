import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CreditCard, Clock, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';

export default function AdvocatePayments() {
  const { user } = useAuth();

  const { data: orders } = useQuery({
    queryKey: ['advocate-payments', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          work_type:work_types(name)
        `)
        .eq('advocate_id', user?.id)
        .in('status', ['completed', 'payment_initiated', 'payment_received'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const pendingPayments = orders?.filter(o => o.status === 'completed' || o.status === 'payment_initiated') || [];
  const completedPayments = orders?.filter(o => o.status === 'payment_received') || [];

  const totalPending = pendingPayments.reduce((sum, o) => sum + Number(o.price) + Number(o.commission), 0);
  const totalCompleted = completedPayments.reduce((sum, o) => sum + Number(o.price) + Number(o.commission), 0);

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold">Payments</h1>
          <p className="text-muted-foreground text-sm">Manage your payment status</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-orange-600 mb-2">
                <Clock className="w-4 h-4" />
                <span className="text-sm">Pending</span>
              </div>
              <p className="text-2xl font-bold">₹{totalPending.toFixed(0)}</p>
              <p className="text-xs text-muted-foreground">{pendingPayments.length} orders</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-green-600 mb-2">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm">Completed</span>
              </div>
              <p className="text-2xl font-bold">₹{totalCompleted.toFixed(0)}</p>
              <p className="text-xs text-muted-foreground">{completedPayments.length} orders</p>
            </CardContent>
          </Card>
        </div>

        {/* Payment Details Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              Payment Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-muted-foreground mb-1">UPI</p>
              <p className="font-medium">advsewa@paytm</p>
            </div>
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-muted-foreground mb-1">Bank Transfer</p>
              <p className="font-medium">HDFC Bank - 50100XXXXXXX</p>
              <p className="text-xs text-muted-foreground">IFSC: HDFC0001234</p>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Payment is manual. Share screenshot with admin after payment.
            </p>
          </CardContent>
        </Card>

        {/* Pending Payments */}
        {pendingPayments.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-medium">Pending Payments</h3>
            {pendingPayments.map((order) => (
              <Card key={order.id}>
                <CardContent className="p-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-medium">{order.work_type?.name}</p>
                      <p className="text-xs text-muted-foreground">{order.order_number}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">₹{Number(order.price) + Number(order.commission)}</p>
                      <Badge variant="outline" className="text-xs">
                        {order.status === 'payment_initiated' ? 'Initiated' : 'Pending'}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Completed Payments */}
        {completedPayments.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-medium">Completed Payments</h3>
            {completedPayments.map((order) => (
              <Card key={order.id}>
                <CardContent className="p-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-medium">{order.work_type?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(order.created_at), 'dd MMM yyyy')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-green-600">₹{Number(order.price) + Number(order.commission)}</p>
                      <Badge className="bg-green-100 text-green-800 text-xs">Paid</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </BottomNav>
  );
}
