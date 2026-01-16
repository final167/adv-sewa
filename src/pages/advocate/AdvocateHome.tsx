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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Building2, FileText, AlertCircle, ChevronRight, Loader2, Gift } from 'lucide-react';

type CreateStep = 'court' | 'work' | 'details' | 'confirm';

const FIRST_ORDER_DISCOUNT = 0.20; // 20%

export default function AdvocateHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState<CreateStep>('court');
  const [selectedCourt, setSelectedCourt] = useState<string>('');
  const [selectedWorkType, setSelectedWorkType] = useState<string>('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [commissionRate, setCommissionRate] = useState(0.18);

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
  const commission = price * commissionRate;
  const total = price + commission;

  const handleSubmit = async () => {
    if (!user || !selectedCourt || !selectedWorkType) return;

    setLoading(true);
    try {
      // Create order
      const { error: orderError } = await supabase.from('orders').insert({
        advocate_id: user.id,
        court_id: selectedCourt,
        work_type_id: selectedWorkType,
        description: description || null,
        instructions: instructions || null,
        is_urgent: isUrgent,
        price,
        commission,
        order_number: '', // Placeholder - trigger will generate actual value
      } as never);

      if (orderError) throw orderError;

      // If discount was used, mark it in profile
      if (canGetDiscount) {
        await supabase
          .from('profiles')
          .update({ first_order_discount_used: true })
          .eq('user_id', user.id);
      }

      toast.success('Order created successfully!');
      navigate('/advocate/orders');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create order';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 'court':
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Select Court
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={selectedCourt} onValueChange={setSelectedCourt}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a court" />
                </SelectTrigger>
                <SelectContent>
                  {courts?.filter(c => c.court_type === 'high_court').map(court => (
                    <SelectItem key={court.id} value={court.id}>
                      <span className="font-medium">{court.name}</span>
                    </SelectItem>
                  ))}
                  <div className="px-2 py-1 text-xs text-muted-foreground">District Courts</div>
                  {courts?.filter(c => c.court_type === 'district_court').map(court => (
                    <SelectItem key={court.id} value={court.id}>
                      {court.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedCourtData && (
                <div className="p-3 bg-muted rounded-lg text-sm">
                  <p className="text-muted-foreground">{selectedCourtData.address}</p>
                </div>
              )}

              <Button 
                onClick={() => setStep('work')} 
                disabled={!selectedCourt}
                className="w-full"
              >
                Continue <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        );

      case 'work':
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Select Work Type
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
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

              {selectedWorkTypeData && (
                <div className="p-3 bg-muted rounded-lg text-sm space-y-1">
                  <p>{selectedWorkTypeData.description}</p>
                  <div className="flex justify-between pt-2">
                    <span>Normal: ₹{selectedWorkTypeData.normal_price}</span>
                    <span className="text-destructive">Urgent: ₹{selectedWorkTypeData.urgent_price}</span>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('court')} className="flex-1">
                  Back
                </Button>
                <Button 
                  onClick={() => setStep('details')} 
                  disabled={!selectedWorkType}
                  className="flex-1"
                >
                  Continue <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );

      case 'details':
        return (
          <Card>
            <CardHeader>
              <CardTitle>Work Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea 
                  placeholder="Describe the work (case number, party names, etc.)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </div>

              <div className="space-y-2">
                <Label>Special Instructions (Optional)</Label>
                <Textarea 
                  placeholder="Any specific instructions for the clerk"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={2}
                />
              </div>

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

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('work')} className="flex-1">
                  Back
                </Button>
                <Button onClick={() => setStep('confirm')} className="flex-1">
                  Continue <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );

      case 'confirm':
        return (
          <Card>
            <CardHeader>
              <CardTitle>Confirm Order</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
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
                <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="font-medium text-green-700 dark:text-green-400">20% First Order Discount!</p>
                    <p className="text-xs text-green-600">Verified advocate benefit</p>
                  </div>
                </div>
              )}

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
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>Platform Fee ({(commissionRate * 100).toFixed(0)}%)</span>
                  <span>₹{commission.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-medium text-lg pt-2 border-t">
                  <span>Total</span>
                  <span>₹{total.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep('details')} className="flex-1">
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
        <div>
          <h1 className="text-2xl font-bold">Create Request</h1>
          <p className="text-muted-foreground text-sm">Step {
            step === 'court' ? '1/4' : 
            step === 'work' ? '2/4' : 
            step === 'details' ? '3/4' : '4/4'
          }</p>
        </div>

        {/* Progress indicator */}
        <div className="flex gap-1">
          {['court', 'work', 'details', 'confirm'].map((s, i) => (
            <div 
              key={s}
              className={`h-1 flex-1 rounded-full ${
                ['court', 'work', 'details', 'confirm'].indexOf(step) >= i 
                  ? 'bg-primary' 
                  : 'bg-muted'
              }`}
            />
          ))}
        </div>

        {renderStep()}
      </div>
    </BottomNav>
  );
}
