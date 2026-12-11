import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Card, CardContent } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, ChevronRight, RotateCcw, Info } from 'lucide-react';
import { format } from 'date-fns';
import { PendingPaymentBanner } from '@/components/advocate/PendingPaymentBanner';
import { getStatusInfo } from '@/lib/orderStatusConfig';

export default function AdvocateOrders() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: orders, isLoading } = useQuery({
    queryKey: ['advocate-orders', user?.id],
    queryFn: async () => {
      const { data, error } = await backend
        .from('orders')
        .select(`id, order_number, status, is_urgent, price, created_at, court_id, work_type_id, description, court:courts(name, code, court_type), work_type:work_types(name)`)
        .eq('advocate_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  // Real-time subscription for advocate's orders
  useEffect(() => {
    if (!user?.id) return;
    const channel = backend
      .channel('advocate-orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `advocate_id=eq.${user.id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['advocate-orders', user.id] });
      })
      .subscribe();
    return () => { backend.removeChannel(channel); };
  }, [user?.id, queryClient]);

  return (
    <BottomNav>
      <NativeHeader title="My Orders" subtitle="Track your court work requests" />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">
        <PendingPaymentBanner />

        {orders?.some(order => order.status === 'payment_verification_pending') && (
          <div className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-sm">
              Your order is placed. We will contact you after your payment is verified.
            </p>
          </div>
        )}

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
              const status = getStatusInfo(order.status);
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
                          <Badge className={`${status.badgeClass} border-0 text-xs font-medium`}>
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

                      <div className="flex justify-end gap-1 mt-3 pt-3 border-t border-border">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[13px] h-8 px-2"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate('/advocate', {
                              state: {
                                reorder: {
                                  court_id: order.court_id,
                                  court_type: order.court?.court_type ?? '',
                                  work_type_id: order.work_type_id,
                                  is_urgent: !!order.is_urgent,
                                  description: order.description ?? '',
                                },
                              },
                            });
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />
                          Order again
                        </Button>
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