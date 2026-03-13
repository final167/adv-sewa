import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Badge } from '@/components/ui/badge';
import { CreditCard, Clock, CheckCircle2, QrCode, Building2, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface PaymentSetting {
  setting_key: string;
  setting_value: string;
}

export default function AdvocatePayments() {
  const { user } = useAuth();

  const { data: orders } = useQuery({
    queryKey: ['advocate-payments', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`id, order_number, status, price, commission, created_at, work_type:work_types(name)`)
        .eq('advocate_id', user?.id)
        .in('status', ['completed', 'payment_initiated', 'payment_received'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: paymentSettings } = useQuery({
    queryKey: ['payment-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('payment_settings').select('setting_key, setting_value');
      if (error) throw error;
      const settingsMap: Record<string, string> = {};
      data?.forEach((s: PaymentSetting) => { settingsMap[s.setting_key] = s.setting_value; });
      return settingsMap;
    },
  });

  const pendingPayments = orders?.filter(o => o.status === 'completed' || o.status === 'payment_initiated') || [];
  const completedPayments = orders?.filter(o => o.status === 'payment_received') || [];
  const totalPending = pendingPayments.reduce((sum, o) => sum + Number(o.price) + Number(o.commission), 0);
  const totalCompleted = completedPayments.reduce((sum, o) => sum + Number(o.price) + Number(o.commission), 0);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const hasUpiDetails = paymentSettings?.upi_id;
  const hasBankDetails = paymentSettings?.account_number && paymentSettings?.bank_name;
  const hasQrCode = paymentSettings?.qr_code_url;

  return (
    <BottomNav>
      <NativeHeader title="Payments" subtitle="Manage your payment status" />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">
        <div className="px-3 py-2 bg-muted rounded-xl">
          <p className="text-xs text-muted-foreground">Note: Payment system may be updated in future versions for faster order processing.</p>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 gap-3">
          <AnimatedCard index={0}>
            <Card className="bg-warning/5">
              <CardContent className="p-4">
                <div className="w-10 h-10 rounded-2xl bg-warning/10 flex items-center justify-center mb-3">
                  <Clock className="w-5 h-5 text-warning" />
                </div>
                <p className="text-xs text-muted-foreground font-medium">Pending</p>
                <p className="text-2xl font-bold mt-0.5">₹{totalPending.toFixed(0)}</p>
                <p className="text-xs text-muted-foreground">{pendingPayments.length} orders</p>
              </CardContent>
            </Card>
          </AnimatedCard>
          <AnimatedCard index={1}>
            <Card className="bg-success/5">
              <CardContent className="p-4">
                <div className="w-10 h-10 rounded-2xl bg-success/10 flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                </div>
                <p className="text-xs text-muted-foreground font-medium">Completed</p>
                <p className="text-2xl font-bold mt-0.5">₹{totalCompleted.toFixed(0)}</p>
                <p className="text-xs text-muted-foreground">{completedPayments.length} orders</p>
              </CardContent>
            </Card>
          </AnimatedCard>
        </div>

        {/* Payment Details */}
        <AnimatedCard index={2}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-primary" />
                </div>
                Payment Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {hasQrCode && (
                <div className="flex flex-col items-center p-4 bg-muted rounded-2xl">
                  <QrCode className="w-5 h-5 mb-2 text-muted-foreground" />
                  <img src={paymentSettings.qr_code_url} alt="QR Code" className="w-40 h-40 object-contain rounded-xl" />
                  <p className="text-xs text-muted-foreground mt-2">Scan to pay</p>
                </div>
              )}
              {hasUpiDetails && (
                <div className="p-4 bg-muted rounded-2xl">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">UPI ID</p>
                      <p className="font-medium">{paymentSettings.upi_id}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => copyToClipboard(paymentSettings.upi_id, 'UPI ID')}>
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
              {hasBankDetails && (
                <div className="p-4 bg-muted rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Building2 className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground">Bank Transfer</span>
                  </div>
                  {paymentSettings.account_holder && (
                    <div className="flex justify-between"><span className="text-muted-foreground">Name:</span><span className="font-medium">{paymentSettings.account_holder}</span></div>
                  )}
                  <div className="flex justify-between"><span className="text-muted-foreground">Bank:</span><span className="font-medium">{paymentSettings.bank_name}</span></div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">A/C No:</span>
                    <div className="flex items-center gap-1">
                      <span className="font-medium">{paymentSettings.account_number}</span>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyToClipboard(paymentSettings.account_number, 'Account number')}>
                        <Copy className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  {paymentSettings.ifsc_code && (
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">IFSC:</span>
                      <div className="flex items-center gap-1">
                        <span className="font-medium">{paymentSettings.ifsc_code}</span>
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyToClipboard(paymentSettings.ifsc_code, 'IFSC code')}>
                          <Copy className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!hasUpiDetails && !hasBankDetails && (
                <p className="text-center text-muted-foreground py-6">Payment details not configured yet</p>
              )}
              <p className="text-xs text-muted-foreground text-center">Payment is manual. Share screenshot with admin after payment.</p>
            </CardContent>
          </Card>
        </AnimatedCard>

        {/* Pending Payments */}
        {pendingPayments.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-semibold text-[15px]">Pending Payments</h3>
            {pendingPayments.map((order, i) => (
              <AnimatedCard index={3 + i} key={order.id}>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium">{order.work_type?.name}</p>
                        <p className="text-xs text-muted-foreground">{order.order_number}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">₹{Number(order.price) + Number(order.commission)}</p>
                        <Badge className="bg-warning/10 text-warning border-0 text-xs">
                          {order.status === 'payment_initiated' ? 'Initiated' : 'Pending'}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </AnimatedCard>
            ))}
          </div>
        )}

        {/* Completed */}
        {completedPayments.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-semibold text-[15px]">Completed Payments</h3>
            {completedPayments.map((order, i) => (
              <AnimatedCard index={3 + pendingPayments.length + i} key={order.id}>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium">{order.work_type?.name}</p>
                        <p className="text-xs text-muted-foreground">{format(new Date(order.created_at), 'dd MMM yyyy')}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-success">₹{Number(order.price) + Number(order.commission)}</p>
                        <Badge className="bg-success/10 text-success border-0 text-xs">Paid</Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </AnimatedCard>
            ))}
          </div>
        )}
      </div>
    </BottomNav>
  );
}