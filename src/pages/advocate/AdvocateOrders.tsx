import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import BottomNav from '@/components/layout/BottomNav';
import { Card, CardContent } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, Clock, CheckCircle2, CreditCard, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { PendingPaymentBanner } from '@/components/advocate/PendingPaymentBanner';

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
  assigned: { label: 'Assigned', color: 'bg-blue-100 text-blue-800', icon: FileText },
  in_process: { label: 'In Process', color: 'bg-purple-100 text-purple-800', icon: FileText },
  proof_uploaded: { label: 'Proof Uploaded', color: 'bg-indigo-100 text-indigo-800', icon: FileText },
  completed: { label: 'Completed', color: 'bg-green-100 text-green-800', icon: CheckCircle2 },
  payment_initiated: { label: 'Payment Initiated', color: 'bg-orange-100 text-orange-800', icon: CreditCard },
  payment_received: { label: 'Payment Received', color: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
};

export default function AdvocateOrders() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: orders, isLoading } = useQuery({
    queryKey: ['advocate-orders', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          court:courts(name, code),
          work_type:work_types(name)
        `)
        .eq('advocate_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        {/* Pending Payment Warning Banner */}
        <PendingPaymentBanner />

        <div>
          <h1 className="text-2xl font-bold">My Orders</h1>
          <p className="text-muted-foreground text-sm">Track your court work requests</p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : orders?.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No orders yet</p>
              <p className="text-sm text-muted-foreground">Create your first request from Home</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {orders?.map((order, index) => {
              const status = statusConfig[order.status] || statusConfig.pending;
              const StatusIcon = status.icon;
              const showPaymentBadge = order.status === 'proof_uploaded';
              
              return (
                <AnimatedCard index={index} key={order.id}>
                <Card 
                  className="overflow-hidden cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => navigate(`/advocate/orders/${order.id}`)}
                >
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-mono text-sm text-muted-foreground">{order.order_number}</p>
                        <p className="font-medium">{order.work_type?.name}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge className={status.color}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {status.label}
                        </Badge>
                        {showPaymentBadge && (
                          <Badge variant="outline" className="text-primary border-primary">
                            Payment Required
                          </Badge>
                        )}
                      </div>
                    </div>
                    
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Court</span>
                        <span>{order.court?.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Amount</span>
                        <span className="font-medium">₹{Number(order.price)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Created</span>
                        <span>{format(new Date(order.created_at), 'dd MMM yyyy')}</span>
                      </div>
                      {order.is_urgent && (
                        <Badge variant="destructive" className="mt-2">Urgent</Badge>
                      )}
                    </div>

                    <div className="flex justify-end mt-3 pt-2 border-t">
                      <Button variant="ghost" size="sm" className="text-primary">
                        View Details
                        <ChevronRight className="w-4 h-4 ml-1" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
                </AnimatedCard>
              );
            })}

          </div>
        )}
      </div>
    </BottomNav>
  );
}
