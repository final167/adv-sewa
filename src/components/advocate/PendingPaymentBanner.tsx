import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Clock, CreditCard } from 'lucide-react';
import { differenceInHours, differenceInMinutes, addHours } from 'date-fns';

const PAYMENT_DEADLINE_HOURS = 48;

interface PendingPaymentInfo {
  orderId: string;
  orderNumber: string;
  proofUploadedAt: string;
  hoursRemaining: number;
  minutesRemaining: number;
}

export function usePendingPayment() {
  const { user } = useAuth();

  // Fetch orders with status 'proof_uploaded' (payment pending)
  const { data: pendingPaymentOrders, refetch } = useQuery({
    queryKey: ['pending-payment-orders', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          status,
          price,
          created_at,
          completed_at,
          work_type:work_types(name)
        `)
        .eq('advocate_id', user?.id)
        .eq('status', 'proof_uploaded')
        .order('completed_at', { ascending: true });
      
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
    refetchInterval: 60000, // Refresh every minute
  });

  const hasPendingPayment = pendingPaymentOrders && pendingPaymentOrders.length > 0;
  const pendingOrder = pendingPaymentOrders?.[0];

  // Calculate deadline
  let pendingPaymentInfo: PendingPaymentInfo | null = null;
  
  if (pendingOrder && pendingOrder.completed_at) {
    const deadline = addHours(new Date(pendingOrder.completed_at), PAYMENT_DEADLINE_HOURS);
    const now = new Date();
    const hoursRemaining = Math.max(0, differenceInHours(deadline, now));
    const minutesRemaining = Math.max(0, differenceInMinutes(deadline, now) % 60);

    pendingPaymentInfo = {
      orderId: pendingOrder.id,
      orderNumber: pendingOrder.order_number,
      proofUploadedAt: pendingOrder.completed_at,
      hoursRemaining,
      minutesRemaining,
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
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0 });

  // Update countdown every minute
  useEffect(() => {
    if (!pendingPaymentInfo) return;

    const updateCountdown = () => {
      const deadline = addHours(
        new Date(pendingPaymentInfo.proofUploadedAt), 
        PAYMENT_DEADLINE_HOURS
      );
      const now = new Date();
      const hoursRemaining = Math.max(0, differenceInHours(deadline, now));
      const minutesRemaining = Math.max(0, differenceInMinutes(deadline, now) % 60);
      setCountdown({ hours: hoursRemaining, minutes: minutesRemaining });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);
    return () => clearInterval(interval);
  }, [pendingPaymentInfo]);

  if (!hasPendingPayment || !pendingPaymentInfo) return null;

  const isUrgent = countdown.hours < 12;

  return (
    <Alert 
      variant="destructive" 
      className={`border-2 ${isUrgent ? 'border-red-500 bg-red-50 dark:bg-red-950/30' : 'border-orange-500 bg-orange-50 dark:bg-orange-950/30'} ${className}`}
    >
      <AlertTriangle className="h-5 w-5" />
      <AlertTitle className="flex items-center gap-2 text-base font-semibold">
        Payment Pending – Complete payment to proceed
      </AlertTitle>
      <AlertDescription className="mt-2 space-y-3">
        <div className="flex items-center gap-2 text-sm">
          <Clock className="h-4 w-4" />
          <span className="font-medium">
            Time remaining: {countdown.hours}h {countdown.minutes}m
          </span>
        </div>
        <p className="text-sm">
          Order #{pendingPaymentInfo.orderNumber} requires payment. 
          {countdown.hours < 12 && ' Complete payment urgently!'}
        </p>
        <Button 
          size="sm" 
          className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white"
          onClick={() => navigate(`/advocate/orders/${pendingPaymentInfo.orderId}`)}
        >
          <CreditCard className="w-4 h-4 mr-2" />
          PAY NOW
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// Sticky floating PAY NOW button for order details page
export function StickyPayNowButton({ 
  orderId, 
  onPayNow 
}: { 
  orderId: string; 
  onPayNow: () => void;
}) {
  return (
    <div className="fixed bottom-20 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pointer-events-none z-40">
      <div className="max-w-md mx-auto pointer-events-auto">
        <Button 
          size="lg"
          className="w-full bg-red-600 hover:bg-red-700 text-white shadow-lg animate-pulse"
          onClick={onPayNow}
        >
          <CreditCard className="w-5 h-5 mr-2" />
          PAY NOW
        </Button>
      </div>
    </div>
  );
}
