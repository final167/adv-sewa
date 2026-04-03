import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Card, CardContent } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, Clock, CheckCircle2, CreditCard, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { PendingPaymentBanner } from '@/components/advocate/PendingPaymentBanner';

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  payment_pending: { label: 'Payment Pending', color: 'bg-warning/10 text-warning', icon: CreditCard },
  pending: { label: 'Pending', color: 'bg-warning/10 text-warning', icon: Clock },
  assigned: { label: 'Assigned', color: 'bg-primary/10 text-primary', icon: FileText },
  in_process: { label: 'In Process', color: 'bg-accent text-accent-foreground', icon: FileText },
  proof_uploaded: { label: 'Proof Uploaded', color: 'bg-primary/10 text-primary', icon: FileText },
  completed: { label: 'Completed', color: 'bg-success/10 text-success', icon: CheckCircle2 },
  payment_initiated: { label: 'Payment Initiated', color: 'bg-warning/10 text-warning', icon: CreditCard },
  payment_received: { label: 'Payment Received', color: 'bg-success/10 text-success', icon: CheckCircle2 },
};

export default function AdvocateOrders() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: orders, isLoading } = useQuery({
    queryKey: ['advocate-orders', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`id, order_number, status, is_urgent, price, created_at, court:courts(name, code), work_type:work_types(name)`)
        .eq('advocate_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  return (
    <BottomNav>
      <NativeHeader title="My Orders" subtitle="Track your court work requests" />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">
        <PendingPaymentBanner />

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : orders?.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="font-medium text-foreground">No orders yet</p>
              <p className="text-sm text-muted-foreground mt-1">Create your first request from Home</p>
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
                    className="overflow-hidden cursor-pointer"
                    onClick={() => navigate(`/advocate/orders/${order.id}`)}
                  >
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-mono text-xs text-muted-foreground">{order.order_number}</p>
                          <p className="font-semibold text-[15px] mt-0.5">{order.work_type?.name}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <Badge className={`${status.color} border-0 text-xs font-medium`}>
                            <StatusIcon className="w-3 h-3 mr-1" />
                            {status.label}
                          </Badge>
                          {showPaymentBadge && (
                            <Badge className="bg-warning/10 text-warning border-0 text-xs">
                              Payment Required
                            </Badge>
                          )}
                        </div>
                      </div>
                      
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Court</span>
                          <span className="font-medium">{order.court?.name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Amount</span>
                          <span className="font-semibold">₹{Number(order.price)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Created</span>
                          <span>{format(new Date(order.created_at), 'dd MMM yyyy')}</span>
                        </div>
                        {order.is_urgent && (
                          <Badge className="bg-destructive/10 text-destructive border-0 mt-1">Urgent</Badge>
                        )}
                      </div>

                      <div className="flex justify-end mt-3 pt-3 border-t border-border">
                        <Button variant="ghost" size="sm" className="text-primary text-[13px] h-8 px-2">
                          View Details
                          <ChevronRight className="w-4 h-4 ml-0.5" />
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