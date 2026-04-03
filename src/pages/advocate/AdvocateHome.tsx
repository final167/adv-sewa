import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Building2, FileText, AlertCircle, ChevronRight, Loader2, Gift } from 'lucide-react';
import { PendingPaymentBanner } from '@/components/advocate/PendingPaymentBanner';

type CreateStep = 'request' | 'confirm' | 'payment';

const FIRST_ORDER_DISCOUNT = 0.20;

export default function AdvocateHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState<CreateStep>('request');
  const [courtType, setCourtType] = useState<string>('');
  const [selectedCourt, setSelectedCourt] = useState<string>('');
  const [selectedWorkType, setSelectedWorkType] = useState<string>('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [commissionRate, setCommissionRate] = useState(0.18);

  const { data: profile } = useQuery({
    queryKey: ['advocate-profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('verification_status, first_order_discount_used')
        .eq('user_id', user?.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  useEffect(() => {
    const fetchCommission = async () => {
      const { data } = await supabase
        .from('payment_settings')
        .select('setting_value')
        .eq('setting_key', 'commission_percent')
        .maybeSingle();
      if (data?.setting_value) {
        setCommissionRate(parseFloat(data.setting_value) / 100);
      }
    };
    fetchCommission();
  }, []);

  const { data: courts } = useQuery({
    queryKey: ['courts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('courts').select('*').order('court_type', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: workTypes } = useQuery({
    queryKey: ['workTypes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('work_types').select('*').order('name');
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => { setSelectedCourt(''); }, [courtType]);

  const filteredCourts = courts?.filter(c => {
    if (courtType === 'high_court') return c.court_type === 'high_court';
    if (courtType === 'district_court') return c.court_type === 'district_court';
    return false;
  });

  const selectedCourtData = courts?.find(c => c.id === selectedCourt);
  const selectedWorkTypeData = workTypes?.find(w => w.id === selectedWorkType);
  
  const isVerified = profile?.verification_status === 'verified';
  const canGetDiscount = isVerified && !profile?.first_order_discount_used;
  
  const basePrice = selectedWorkTypeData 
    ? (isUrgent ? Number(selectedWorkTypeData.urgent_price) : Number(selectedWorkTypeData.normal_price))
    : 0;
  const discount = canGetDiscount ? basePrice * FIRST_ORDER_DISCOUNT : 0;
  const price = basePrice - discount;
  const platformFee = Math.round(price * commissionRate * 100) / 100;
  const totalAmount = price;
  const canContinue = selectedCourt && selectedWorkType;

  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!user || !selectedCourt || !selectedWorkType || loading) {
      if (!loading) toast.error('Please fill all required fields');
      return;
    }
    try {
      setLoading(true);
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          advocate_id: user.id,
          court_id: selectedCourt,
          work_type_id: selectedWorkType,
          description: description || null,
          instructions: instructions || null,
          is_urgent: isUrgent,
          price,
          platform_fee: platformFee,
          total_amount: totalAmount,
          commission: 0,
          order_number: `ADV${Date.now()}`,
          status: 'payment_pending' as never,
        } as never)
        .select()
        .single();

      if (orderError) throw orderError;

      if (canGetDiscount) {
        await supabase.from('profiles').update({ first_order_discount_used: true }).eq('user_id', user.id);
      }

      setCreatedOrderId(orderData.id);
      setStep('payment');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create order';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 'request':
        return (
          <AnimatedCard index={0}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Building2 className="w-4 h-4 text-primary" />
                  </div>
                  Request Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[13px]">Court Type</Label>
                  <Select value={courtType} onValueChange={setCourtType}>
                    <SelectTrigger><SelectValue placeholder="Select court type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="high_court">High Court</SelectItem>
                      <SelectItem value="district_court">District Court</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-[13px]">Select Court</Label>
                  <Select value={selectedCourt} onValueChange={setSelectedCourt} disabled={!courtType}>
                    <SelectTrigger><SelectValue placeholder={courtType ? "Choose a court" : "Select court type first"} /></SelectTrigger>
                    <SelectContent>
                      {filteredCourts?.map(court => (
                        <SelectItem key={court.id} value={court.id}>{court.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedCourtData?.address && (
                    <p className="text-xs text-muted-foreground">{selectedCourtData.address}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-[13px]">Work Type</Label>
                  <Select value={selectedWorkType} onValueChange={setSelectedWorkType}>
                    <SelectTrigger><SelectValue placeholder="Choose work type" /></SelectTrigger>
                    <SelectContent>
                      {workTypes?.map(work => (
                        <SelectItem key={work.id} value={work.id}>
                          <div className="flex justify-between items-center w-full">
                            <span>{work.name}</span>
                            <span className="text-muted-foreground ml-2">₹{work.normal_price}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedWorkTypeData && (
                  <div className="p-4 bg-muted rounded-2xl text-sm space-y-1">
                    {selectedWorkTypeData.description && (
                      <p className="text-muted-foreground">{selectedWorkTypeData.description}</p>
                    )}
                    <div className="flex justify-between pt-2 font-medium">
                      <span>Normal: ₹{selectedWorkTypeData.normal_price}</span>
                      <span className="text-destructive">Urgent: ₹{selectedWorkTypeData.urgent_price}</span>
                    </div>
                  </div>
                )}

                <Button onClick={() => setStep('confirm')} disabled={!canContinue} className="w-full">
                  Continue <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </CardContent>
            </Card>
          </AnimatedCard>
        );

      case 'confirm':
        return (
          <AnimatedCard index={0}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                    <FileText className="w-4 h-4 text-primary" />
                  </div>
                  Confirm Order
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[13px]">Description</Label>
                  <Textarea 
                    placeholder="Case number, party names, etc."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="rounded-2xl"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[13px]">Special Instructions (Optional)</Label>
                  <Textarea 
                    placeholder="Any specific instructions"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    rows={2}
                    className="rounded-2xl"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-destructive/5 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                      <AlertCircle className="w-5 h-5 text-destructive" />
                    </div>
                    <div>
                      <p className="font-medium text-[15px]">Urgent Request</p>
                      <p className="text-xs text-muted-foreground">Priority processing</p>
                    </div>
                  </div>
                  <Switch checked={isUrgent} onCheckedChange={setIsUrgent} />
                </div>

                <div className="space-y-3 p-4 bg-muted rounded-2xl">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Court</span>
                    <span className="font-medium">{selectedCourtData?.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Work Type</span>
                    <span className="font-medium">{selectedWorkTypeData?.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Priority</span>
                    <span className={isUrgent ? "font-medium text-destructive" : "font-medium"}>
                      {isUrgent ? 'Urgent' : 'Normal'}
                    </span>
                  </div>
                </div>

                {canGetDiscount && (
                  <div className="p-4 bg-success/5 rounded-2xl flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                      <Gift className="w-5 h-5 text-success" />
                    </div>
                    <div>
                      <p className="font-semibold text-success text-[15px]">20% First Order Discount!</p>
                      <p className="text-xs text-success/70">Verified advocate benefit</p>
                    </div>
                  </div>
                )}

                <div className="space-y-2 p-4 bg-muted rounded-2xl">
                  <div className="flex justify-between text-sm">
                    <span>Work Charges</span>
                    <span>₹{basePrice.toFixed(2)}</span>
                  </div>
                  {canGetDiscount && (
                    <div className="flex justify-between text-sm text-success">
                      <span>First Order Discount (20%)</span>
                      <span>-₹{discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-lg pt-2 border-t border-border">
                    <span>Total</span>
                    <span>₹{price.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setStep('request')} className="flex-1">
                    Back
                  </Button>
                  <Button onClick={handleSubmit} disabled={loading} className="flex-1">
                    {loading ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</>
                    ) : (
                      'Confirm Order'
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </AnimatedCard>
        );

      case 'payment':
        return (
          <AnimatedCard index={0}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-warning/10 flex items-center justify-center">
                    <AlertCircle className="w-4 h-4 text-warning" />
                  </div>
                  Complete Payment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-warning/5 rounded-2xl text-center space-y-2">
                  <p className="text-lg font-semibold">₹{price.toFixed(2)}</p>
                  <p className="text-sm text-muted-foreground">
                    Complete payment to confirm your order.
                  </p>
                </div>

                <div className="space-y-3 p-4 bg-muted rounded-2xl text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Order</span>
                    <span className="font-medium">{selectedWorkTypeData?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Court</span>
                    <span className="font-medium">{selectedCourtData?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Priority</span>
                    <span className={isUrgent ? "font-medium text-destructive" : "font-medium"}>
                      {isUrgent ? 'Urgent' : 'Normal'}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground text-center">
                  Payment options will be available here in the next update.
                </p>

                <Button 
                  variant="outline" 
                  onClick={() => navigate('/advocate/orders')} 
                  className="w-full"
                >
                  Go to My Orders
                </Button>
              </CardContent>
            </Card>
          </AnimatedCard>
        );
    }
  };

  return (
    <BottomNav>
      <NativeHeader 
        title="Create Request" 
        subtitle={`Step ${step === 'request' ? '1' : step === 'confirm' ? '2' : '3'} of 3`}
      />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">
        <PendingPaymentBanner />

        {/* Progress indicator */}
        <div className="flex gap-1.5">
          {['request', 'confirm', 'payment'].map((s, i) => (
            <div 
              key={s}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                ['request', 'confirm', 'payment'].indexOf(step) >= i 
                  ? 'bg-primary' 
                  : 'bg-border'
              }`}
            />
          ))}
        </div>

        {renderStep()}
      </div>
    </BottomNav>
  );
}