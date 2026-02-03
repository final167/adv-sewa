import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Building2, FileText, AlertCircle, ChevronRight, Loader2, Gift, Ban } from 'lucide-react';
import { PendingPaymentBanner, usePendingPayment } from '@/components/advocate/PendingPaymentBanner';

type CreateStep = 'request' | 'confirm';

const FIRST_ORDER_DISCOUNT = 0.20; // 20%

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

  // Check for pending payments (blocks new order creation)
  const { hasPendingPayment, pendingPaymentInfo } = usePendingPayment();

  // Fetch profile for discount eligibility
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

  // Fetch commission rate from payment_settings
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
      const { data, error } = await supabase
        .from('courts')
        .select('*')
        .order('court_type', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: workTypes } = useQuery({
    queryKey: ['workTypes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_types')
        .select('*')
        .order('name');
      if (error) throw error;
      return data;
    },
  });

  // Reset court selection when court type changes
  useEffect(() => {
    setSelectedCourt('');
  }, [courtType]);

  // Filter courts by selected type
  const filteredCourts = courts?.filter(c => {
    if (courtType === 'high_court') return c.court_type === 'high_court';
    if (courtType === 'district_court') return c.court_type === 'district_court';
    return false;
  });

  const selectedCourtData = courts?.find(c => c.id === selectedCourt);
  const selectedWorkTypeData = workTypes?.find(w => w.id === selectedWorkType);
  
  // Check if eligible for first-order discount
  const isVerified = profile?.verification_status === 'verified';
  const canGetDiscount = isVerified && !profile?.first_order_discount_used;
  
  const basePrice = selectedWorkTypeData 
    ? (isUrgent ? Number(selectedWorkTypeData.urgent_price) : Number(selectedWorkTypeData.normal_price))
    : 0;
  const discount = canGetDiscount ? basePrice * FIRST_ORDER_DISCOUNT : 0;
  const price = basePrice - discount;

  const canContinue = selectedCourt && selectedWorkType;

  const handleSubmit = async () => {
    if (!user || !selectedCourt || !selectedWorkType) {
      console.error('Missing required fields:', { user: !!user, selectedCourt, selectedWorkType });
      toast.error('Please fill all required fields');
      return;
    }

    setLoading(true);
    console.log('Creating order with data:', {
      advocate_id: user.id,
      court_id: selectedCourt,
      work_type_id: selectedWorkType,
      is_urgent: isUrgent,
      price,
    });

    try {
      // Create order - store only work price, no platform fee added
      // Platform fee (commission) will be calculated on Clerk side
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          advocate_id: user.id,
          court_id: selectedCourt,
          work_type_id: selectedWorkType,
          description: description || null,
          instructions: instructions || null,
          is_urgent: isUrgent,
          price, // Work charge only
          commission: 0, // Platform fee not added to order - calculated on Clerk side
          order_number: `ADV${Date.now()}`, // Temporary - trigger will replace with proper value
        } as never)
        .select()
        .single();

      if (orderError) {
        console.error('Supabase insert error:', orderError);
        throw orderError;
      }

      console.log('Order created successfully:', orderData);

      // If discount was used, mark it in profile
      if (canGetDiscount) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ first_order_discount_used: true })
          .eq('user_id', user.id);
        
        if (profileError) {
          console.warn('Profile update warning:', profileError);
        }
      }

      toast.success('Order created successfully!');
      navigate('/advocate/orders');
    } catch (error: unknown) {
      console.error('Order creation failed:', error);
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
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Request Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Court Type Selection */}
              <div className="space-y-2">
                <Label>Court Type</Label>
                <Select value={courtType} onValueChange={setCourtType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select court type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high_court">High Court</SelectItem>
                    <SelectItem value="district_court">District Court</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Court Selection - filtered by type */}
              <div className="space-y-2">
                <Label>Select Court</Label>
                <Select 
                  value={selectedCourt} 
                  onValueChange={setSelectedCourt}
                  disabled={!courtType}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={courtType ? "Choose a court" : "Select court type first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredCourts?.map(court => (
                      <SelectItem key={court.id} value={court.id}>
                        {court.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedCourtData?.address && (
                  <p className="text-xs text-muted-foreground">{selectedCourtData.address}</p>
                )}
              </div>

              {/* Work Type Selection */}
              <div className="space-y-2">
                <Label>Work Type</Label>
                <Select value={selectedWorkType} onValueChange={setSelectedWorkType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose work type" />
                  </SelectTrigger>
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

              {/* Price Preview */}
              {selectedWorkTypeData && (
                <div className="p-3 bg-muted rounded-lg text-sm space-y-1">
                  {selectedWorkTypeData.description && (
                    <p className="text-muted-foreground">{selectedWorkTypeData.description}</p>
                  )}
                  <div className="flex justify-between pt-2 font-medium">
                    <span>Normal: ₹{selectedWorkTypeData.normal_price}</span>
                    <span className="text-destructive">Urgent: ₹{selectedWorkTypeData.urgent_price}</span>
                  </div>
                </div>
              )}

              <Button 
                onClick={() => setStep('confirm')} 
                disabled={!canContinue}
                className="w-full"
              >
                Continue <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        );

      case 'confirm':
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Details & Confirmation
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Description */}
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea 
                  placeholder="Describe the work (case number, party names, etc.)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </div>

              {/* Special Instructions */}
              <div className="space-y-2">
                <Label>Special Instructions (Optional)</Label>
                <Textarea 
                  placeholder="Any specific instructions for the clerk"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={2}
                />
              </div>

              {/* Urgent Toggle */}
              <div className="flex items-center justify-between p-4 bg-destructive/10 rounded-lg">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-destructive" />
                  <div>
                    <p className="font-medium">Urgent Request</p>
                    <p className="text-sm text-muted-foreground">Priority processing</p>
                  </div>
                </div>
                <Switch checked={isUrgent} onCheckedChange={setIsUrgent} />
              </div>

              {/* Order Summary */}
              <div className="border-t pt-4 space-y-3">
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

              {/* First Order Discount */}
              {canGetDiscount && (
                <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="font-medium text-green-700 dark:text-green-400">20% First Order Discount!</p>
                    <p className="text-xs text-green-600">Verified advocate benefit</p>
                  </div>
                </div>
              )}

              {/* Price Breakdown - Advocate sees only work charges (platform fee hidden) */}
              <div className="border-t pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Work Charges</span>
                  <span>₹{basePrice.toFixed(2)}</span>
                </div>
                {canGetDiscount && (
                  <div className="flex justify-between text-sm text-green-600">
                    <span>First Order Discount (20%)</span>
                    <span>-₹{discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-medium text-lg pt-2 border-t">
                  <span>Total</span>
                  <span>₹{price.toFixed(2)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('request')} className="flex-1">
                  Back
                </Button>
                <Button 
                  onClick={handleSubmit} 
                  disabled={loading}
                  className="flex-1"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Confirm Order'
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
    }
  };

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        {/* Pending Payment Warning Banner */}
        <PendingPaymentBanner />

        <div>
          <h1 className="text-2xl font-bold">Create Request</h1>
          <p className="text-muted-foreground text-sm">
            Step {step === 'request' ? '1' : '2'} of 2
          </p>
        </div>

        {/* Blocked State - Cannot create new orders */}
        {hasPendingPayment && pendingPaymentInfo && (
          <Card className="border-red-300 bg-red-50 dark:bg-red-950/20">
            <CardContent className="py-6 text-center">
              <Ban className="w-12 h-12 mx-auto text-red-500 mb-3" />
              <h3 className="font-semibold text-red-800 dark:text-red-200 mb-2">
                New Order Creation Blocked
              </h3>
              <p className="text-sm text-red-700 dark:text-red-300 mb-4">
                Complete payment for Order #{pendingPaymentInfo.orderNumber} to create new requests.
              </p>
              <Button 
                className="bg-red-600 hover:bg-red-700"
                onClick={() => navigate(`/advocate/orders/${pendingPaymentInfo.orderId}`)}
              >
                Complete Payment Now
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Only show form if no pending payments */}
        {!hasPendingPayment && (
          <>
            {/* Progress indicator - 2 steps */}
            <div className="flex gap-1">
              {['request', 'confirm'].map((s, i) => (
                <div 
                  key={s}
                  className={`h-1 flex-1 rounded-full ${
                    ['request', 'confirm'].indexOf(step) >= i 
                      ? 'bg-primary' 
                      : 'bg-muted'
                  }`}
                />
              ))}
            </div>

            {renderStep()}
          </>
        )}
      </div>
    </BottomNav>
  );
}
