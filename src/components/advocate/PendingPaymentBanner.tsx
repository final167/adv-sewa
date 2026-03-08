import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CreditCard, Bell } from 'lucide-react';

interface PendingPaymentInfo {
  orderId: string;
  orderNumber: string;
}

export function usePendingPayment() {
  const { user } = useAuth();

  // Fetch orders with status 'proof_uploaded' (payment pending)
  // Orders with 'payment_initiated' or later are treated as payment-done
  const { data: pendingPaymentOrders, refetch } = useQuery({
    queryKey: ['pending-payment-orders', user?.id],
    queryFn: async () => {
      // Get orders with proof_uploaded status
      const { data: orders, error } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          status,
          price,
          work_type:work_types(name)
        `)
        .eq('advocate_id', user?.id)
        .eq('status', 'proof_uploaded')
        .order('created_at', { ascending: true });
      
      if (error) throw error;
      if (!orders || orders.length === 0) return [];

      // Check which orders already have payment proofs uploaded
      const orderIds = orders.map(o => o.id);
      const { data: existingProofs } = await supabase
        .from('advocate_payment_proofs')
        .select('order_id')
        .in('order_id', orderIds);

      const orderIdsWithProofs = new Set(existingProofs?.map(p => p.order_id) || []);

      // Filter out orders that already have payment proofs
      return orders.filter(o => !orderIdsWithProofs.has(o.id));
    },
    enabled: !!user?.id,
    refetchInterval: 30000, // Refresh every 30 seconds for realtime feel
  });

  const hasPendingPayment = pendingPaymentOrders && pendingPaymentOrders.length > 0;
  const pendingOrder = pendingPaymentOrders?.[0];

  let pendingPaymentInfo: PendingPaymentInfo | null = null;
  
  if (pendingOrder) {
    pendingPaymentInfo = {
      orderId: pendingOrder.id,
      orderNumber: pendingOrder.order_number,
    };
  }

  return {
    hasPendingPayment,
    pendingPaymentInfo,
    pendingPaymentOrders,
    refetch,
  };
}

interface PendingPaymentBannerProps {
  className?: string;
}

export function PendingPaymentBanner({ className }: PendingPaymentBannerProps) {
  const navigate = useNavigate();
  const { hasPendingPayment, pendingPaymentInfo } = usePendingPayment();

  if (!hasPendingPayment || !pendingPaymentInfo) return null;

  return (
    <div 
      className={`flex items-center justify-between gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Bell className="h-4 w-4 text-amber-600 flex-shrink-0" />
        <p className="text-sm text-amber-800 dark:text-amber-200 truncate">
          Payment pending for #{pendingPaymentInfo.orderNumber}
        </p>
      </div>
      <Button 
        size="sm" 
        variant="default"
        className="flex-shrink-0"
        onClick={() => navigate(`/advocate/orders/${pendingPaymentInfo.orderId}`)}
      >
        <CreditCard className="w-4 h-4 mr-1" />
        Pay Now
      </Button>
    </div>
  );
}

// Sticky floating PAY NOW button for order details page
export function StickyPayNowButton({ 
  onPayNow 
}: { 
  onPayNow: () => void;
}) {
  return (
    <div className="fixed bottom-20 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pointer-events-none z-40">
      <div className="max-w-md mx-auto pointer-events-auto">
        <Button 
          size="lg"
          className="w-full shadow-lg"
          onClick={onPayNow}
        >
          <CreditCard className="w-5 h-5 mr-2" />
          PAY NOW
        </Button>
      </div>
    </div>
  );
}
