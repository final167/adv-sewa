import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';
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
import { Building2, FileText, AlertCircle, ChevronRight, Loader2, Gift, QrCode, Download, Upload, CheckCircle2, Image } from 'lucide-react';
import { PendingPaymentBanner } from '@/components/advocate/PendingPaymentBanner';
import { UrgentSupportMessage } from '@/components/advocate/UrgentSupportMessage';
import { CustomerCarePhone } from '@/components/support/CustomerCarePhone';
import { useCourtTypes } from '@/lib/courtTypes';
import { Disclaimer } from '@/components/legal/Disclaimer';

type CreateStep = 'request' | 'confirm' | 'payment';

export default function AdvocateHome() {
  const navigate = useNavigate();
  const location = useLocation();
  const pendingCourtRef = useRef<string | null>(null);
  const { user } = useAuth();
  const [step, setStep] = useState<CreateStep>('request');
  const submittingRef = useRef(false);
  const [courtType, setCourtType] = useState<string>('');
  const [selectedCourt, setSelectedCourt] = useState<string>('');
  const [selectedWorkType, setSelectedWorkType] = useState<string>('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [contactNumber, setContactNumber] = useState('');

  
  const [commissionRate, setCommissionRate] = useState(0.18);

  // Payment step state
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentSubmitted, setPaymentSubmitted] = useState(false);
  const [quoteRequested, setQuoteRequested] = useState(false);
  const screenshotInputRef = useRef<HTMLInputElement>(null);

  const { data: profile } = useQuery({
    queryKey: ['advocate-profile', user?.id],
    queryFn: async () => {
      const { data, error } = await backend
        .from('profiles')
        .select('verification_status, first_order_discount_used, contact_number, phone_number')
        .eq('user_id', user?.id)
        .maybeSingle();
      if (error) throw error;
      return data as { verification_status: string | null; first_order_discount_used: boolean | null; contact_number: string | null; phone_number: string | null };
    },
    enabled: !!user?.id,
  });

  // Prefill contact number from profile on first load
  useEffect(() => {
    if (!contactNumber && profile?.contact_number) setContactNumber(profile.contact_number);
  }, [profile?.contact_number, contactNumber]);


  const { data: qrCodeUrl } = useQuery({
    queryKey: ['payment-qr-code'],
    queryFn: async () => {
      const { data } = await backend
        .from('payment_settings')
        .select('setting_value')
        .eq('setting_key', 'qr_code_url')
        .maybeSingle();
      return data?.setting_value || '';
    },
  });

  useEffect(() => {
    const fetchCommission = async () => {
      const { data } = await backend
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

  const { data: courtTypes } = useCourtTypes();

  const { data: courts } = useQuery({
    queryKey: ['courts'],
    queryFn: async () => {
      const { data, error } = await backend.from('courts').select('*').order('court_type', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: workTypes } = useQuery({
    queryKey: ['workTypes'],
    queryFn: async () => {
      const { data, error } = await backend.from('work_types').select('*').order('name');
      if (error) throw error;
      return data;
    },
  });

  // Changing the court type clears the court and work type (unless "Order again" is filling them in)
  useEffect(() => {
    setSelectedCourt('');
    if (!pendingCourtRef.current) setSelectedWorkType('');
  }, [courtType]);

  // "Order again" from My Orders: pre-fill the form from the earlier order
  useEffect(() => {
    const re = (location.state as { reorder?: { court_id?: string; court_type?: string; work_type_id?: string; is_urgent?: boolean; description?: string } } | null)?.reorder;
    if (!re) return;
    pendingCourtRef.current = re.court_id ?? null;
    setCourtType(re.court_type || '');
    setSelectedWorkType(re.work_type_id || '');
    setIsUrgent(!!re.is_urgent);
    setDescription(re.description || '');
    window.history.replaceState({}, '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Runs after the reset above, so the re-ordered court is not wiped
  useEffect(() => {
    if (pendingCourtRef.current) {
      setSelectedCourt(pendingCourtRef.current);
      pendingCourtRef.current = null;
    }
  }, [courtType]);

  // Court type -> courts of that type -> work types meant for that court type
  // Compare loosely so older values like "Supreme Court" or "supreme" still match "supreme_court"
  const normType = (v: string | null | undefined) => (v ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const filteredCourts = courts?.filter(c => !!courtType && c.is_active !== false && normType(c.court_type) === normType(courtType));
  // The chosen court decides the work types. If the admin listed work types for that court, show
  // exactly those; otherwise fall back to the work types set for its court type.
  const offeredHere: string[] = courts?.find(c => c.id === selectedCourt)?.work_type_ids ?? [];
  const visibleWorkTypes = workTypes?.filter(w =>
    !!selectedCourt && w.is_active !== false &&
    (offeredHere.length
      ? offeredHere.includes(w.id)
      : (!w.court_types?.length || w.court_types.includes(courtType))));

  // If the chosen work type is not offered at the chosen court, clear it
  useEffect(() => {
    if (selectedCourt && selectedWorkType && workTypes && !visibleWorkTypes?.some(w => w.id === selectedWorkType)) {
      setSelectedWorkType('');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtType, selectedCourt, workTypes, courts]);

  const selectedCourtData = courts?.find(c => c.id === selectedCourt);
  const selectedWorkTypeData = workTypes?.find(w => w.id === selectedWorkType);
  
  const isVerified = profile?.verification_status === 'verified';
  const canGetDiscount = isVerified && !profile?.first_order_discount_used;
  
  const basePrice = selectedWorkTypeData 
    ? (isUrgent ? Number(selectedWorkTypeData.urgent_price) : Number(selectedWorkTypeData.normal_price))
    : 0;
  // First order: the platform waives its own fee and passes it on as the discount, so the
  // clerk is still paid in full (same as on a normal order).
  const normalFee = Math.round(basePrice * commissionRate * 100) / 100;
  const discount = canGetDiscount ? normalFee : 0;
  const price = basePrice - discount;
  const platformFee = canGetDiscount ? 0 : normalFee;
  const discountPercent = Math.round(commissionRate * 100);
  const totalAmount = price;
  const canContinue = selectedCourt && selectedWorkType;
  // Price 0 = custom work (e.g. Misc work): no payment now, admin team gives a quote first
  const isQuoteOnly = !!selectedWorkTypeData && basePrice === 0;

  // Move to payment step WITHOUT creating order
  const handleProceedToPayment = () => {
    if (!user || !selectedCourt || !selectedWorkType) {
      toast.error('Please fill all required fields');
      return;
    }
    if (!contactNumber.trim()) {
      toast.error('Please enter your contact number.');
      return;
    }
    if (!/^\d{10}$/.test(contactNumber.trim())) {
      toast.error('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (isQuoteOnly) {
      handleRequestQuote();
      return;
    }
    setStep('payment');
  };

  // Custom-priced work: create the order with price 0 (no payment, no screenshot).
  // The first-order discount is NOT used here. Admin sets the price later.
  const handleRequestQuote = async () => {
    if (!user || !selectedCourt || !selectedWorkType) return;
    if (!description.trim()) {
      toast.error('Please describe the work so our team can give you a price.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingPayment(true);
    try {
      const { error } = await backend
        .from('orders')
        .insert({
          advocate_id: user.id,
          court_id: selectedCourt,
          work_type_id: selectedWorkType,
          description: description.trim(),
          instructions: instructions || null,
          is_urgent: isUrgent,
          price: 0,
          platform_fee: 0,
          total_amount: 0,
          commission: 0,
          order_number: `ADV${Date.now()}`,
          status: 'payment_pending' as never,
          contact_number: contactNumber.trim(),
        } as never);
      if (error) throw error;
      if (profile?.contact_number !== contactNumber.trim()) {
        await backend.from('profiles').update({ contact_number: contactNumber.trim() } as never).eq('user_id', user.id);
      }
      setQuoteRequested(true);
      setStep('payment');
      toast.success('Quote request sent!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send request');
    } finally {
      submittingRef.current = false;
      setSubmittingPayment(false);
    }
  };


  // Compress image before upload
  const compressImage = async (file: File, maxWidth = 1200, quality = 0.7): Promise<File> => {
    if (!file.type.startsWith('image/')) return file;
    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxWidth / img.width, maxWidth / img.height, 1);
        canvas.width = img.width * ratio;
        canvas.height = img.height * ratio;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) resolve(new File([blob], file.name, { type: 'image/jpeg' }));
          else resolve(file);
        }, 'image/jpeg', quality);
      };
      img.onerror = () => resolve(file);
      img.src = URL.createObjectURL(file);
    });
  };

  const handleScreenshotSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file');
      return;
    }
    setScreenshotFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setScreenshotPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  // Create order AND upload screenshot in one step
  const handlePaymentSubmit = async () => {
    if (!screenshotFile || !user || !selectedCourt || !selectedWorkType) {
      toast.error('Please complete payment and upload screenshot to continue.');
      return;
    }
    // Block a second tap right away (state updates are too slow to stop a fast double tap)
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingPayment(true);
    let createdOrderId: string | null = null;
    try {
      // Prepare the screenshot first, so a bad image never leaves an order without proof
      const compressedFile = await compressImage(screenshotFile);

      // Step 1: Create the order
      const { data: orderData, error: orderError } = await backend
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
          status: 'payment_verification_pending' as never,
          contact_number: contactNumber.trim(),
        } as never)
        .select()
        .single();

      if (orderError) throw orderError;
      createdOrderId = orderData.id;

      // Persist contact number on profile for future prefill
      if (profile?.contact_number !== contactNumber.trim()) {
        await backend.from('profiles').update({ contact_number: contactNumber.trim() } as never).eq('user_id', user.id);
      }


      // Step 2: Upload compressed screenshot
      const fileExt = compressedFile.name.split('.').pop();
      const filePath = `${user.id}/${orderData.id}/payment-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await backend.storage
        .from('advocate-payments')
        .upload(filePath, compressedFile, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = backend.storage
        .from('advocate-payments')
        .getPublicUrl(filePath);

      // Step 3: Save proof record
      const { error: proofError } = await backend
        .from('advocate_payment_proofs')
        .insert({
          order_id: orderData.id,
          uploaded_by: user.id,
          file_url: publicUrl,
          file_name: screenshotFile.name,
          file_type: screenshotFile.type,
          notes: 'Payment screenshot uploaded during order creation',
        });
      if (proofError) throw proofError;

      // Step 4: Apply first order discount if applicable
      if (canGetDiscount) {
        await backend.from('profiles').update({ first_order_discount_used: true }).eq('user_id', user.id);
      }

      setPaymentSubmitted(true);
      toast.success('Payment submitted successfully!');
    } catch (error) {
      // If the order was created but the proof could not be saved, do not leave it
      // waiting for verification with no proof: move it back to "payment pending".
      if (createdOrderId) {
        await backend.from('orders').update({ status: 'payment_pending' as never }).eq('id', createdOrderId);
      }
      const msg = error instanceof Error ? error.message : 'Failed to submit payment';
      toast.error(createdOrderId ? `${msg}. Your order is saved. Please upload the payment proof again from Orders.` : msg);
    } finally {
      submittingRef.current = false;
      setSubmittingPayment(false);
    }
  };

  const handleDownloadQr = async () => {
    if (!qrCodeUrl) return;
    try {
      const response = await fetch(qrCodeUrl);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'payment-qr-code.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download QR code');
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
                      {courtTypes?.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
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
                      {courtType && !filteredCourts?.length && (
                        <div className="px-3 py-2 text-xs text-muted-foreground">No court added for this type yet.</div>
                      )}
                    </SelectContent>
                  </Select>
                  {selectedCourtData?.address && (
                    <p className="text-xs text-muted-foreground">{selectedCourtData.address}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-[13px]">Work Type</Label>
                  <Select value={selectedWorkType} onValueChange={setSelectedWorkType} disabled={!selectedCourt}>
                    <SelectTrigger><SelectValue placeholder={selectedCourt ? 'Choose work type' : 'Select court first'} /></SelectTrigger>
                    <SelectContent>
                      {visibleWorkTypes?.map(work => (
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
                    {isQuoteOnly ? (
                      <p className="pt-2 font-medium">Price on request. Our team will quote after you submit.</p>
                    ) : (
                    <div className="flex justify-between pt-2 font-medium">
                      <span>Normal: ₹{selectedWorkTypeData.normal_price}</span>
                      <span className="text-destructive">Urgent: ₹{selectedWorkTypeData.urgent_price}</span>
                    </div>
                    )}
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
                  <Label className="text-[13px]">
                    Contact Number <span className="text-destructive">*</span>
                  </Label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={10}
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Required so Admin can contact you about this order.
                  </p>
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

                {canGetDiscount && !isQuoteOnly && (
                  <div className="p-4 bg-success/5 rounded-2xl flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                      <Gift className="w-5 h-5 text-success" />
                    </div>
                    <div>
                      <p className="font-semibold text-success text-[15px]">{discountPercent}% First Order Discount!</p>
                      <p className="text-xs text-success/70">Verified advocate benefit</p>
                    </div>
                  </div>
                )}

                <div className="space-y-2 p-4 bg-muted rounded-2xl">
                  <div className="flex justify-between text-sm">
                    <span>Work Charges</span>
                    <span>{isQuoteOnly ? 'Price on request' : `₹${basePrice.toFixed(2)}`}</span>
                  </div>
                  {canGetDiscount && !isQuoteOnly && (
                    <div className="flex justify-between text-sm text-success">
                      <span>First Order Discount ({discountPercent}%)</span>
                      <span>-₹{discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-lg pt-2 border-t border-border">
                    <span>Total</span>
                    <span>{isQuoteOnly ? 'To be quoted' : `₹${price.toFixed(2)}`}</span>
                  </div>
                </div>

                {/* Urgent order warning */}
                {isUrgent && (
                  <Disclaimer text="Urgent requests are prioritized but not guaranteed due to court procedures." />
                )}

                {/* Order creation disclaimer */}
                <Disclaimer text="Note: This platform only connects you with service providers. We do not take responsibility for legal outcomes or court decisions." />

                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setStep('request')} className="flex-1">
                    Back
                  </Button>
                  <Button onClick={handleProceedToPayment} disabled={submittingPayment} className="flex-1">
                    {isQuoteOnly
                      ? (submittingPayment ? 'Sending...' : 'Request Quote')
                      : <>Proceed to Payment <ChevronRight className="w-4 h-4 ml-1" /></>}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </AnimatedCard>
        );

      case 'payment':
        if (quoteRequested) {
          return (
            <AnimatedCard index={0}>
              <Card>
                <CardContent className="py-10 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-green-600" />
                  </div>
                  <h3 className="text-lg font-semibold">Request Received!</h3>
                  <p className="text-sm text-muted-foreground">
                    Hamari team aapko is kaam ka price batayegi. Price milne ke baad aap order se payment kar sakte hain.
                  </p>
                  <p className="text-sm font-medium">You can talk to us about this work right now:</p>
                  <CustomerCarePhone />
                  <Button onClick={() => navigate('/advocate/orders')} className="w-full">
                    Go to My Orders
                  </Button>
                </CardContent>
              </Card>
            </AnimatedCard>
          );
        }
        if (paymentSubmitted) {
          return (
            <AnimatedCard index={0}>
              <Card>
                <CardContent className="py-10 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-green-600" />
                  </div>
                  <h3 className="text-lg font-semibold">Payment Submitted Successfully!</h3>
                  <p className="text-sm text-muted-foreground">
                    Verification may take 4–8 hours. Your order will be confirmed once payment is verified.
                  </p>
                  <Button onClick={() => navigate('/advocate/orders')} className="w-full">
                    Go to My Orders
                  </Button>
                </CardContent>
              </Card>
            </AnimatedCard>
          );
        }

        return (
          <AnimatedCard index={0}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-warning/10 flex items-center justify-center">
                    <QrCode className="w-4 h-4 text-warning" />
                  </div>
                  Complete Payment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Amount display */}
                <div className="p-4 bg-primary/5 rounded-2xl text-center">
                  <p className="text-sm text-muted-foreground">Amount to Pay</p>
                  <p className="text-2xl font-bold text-primary">₹{price.toFixed(2)}</p>
                </div>

                {/* QR Code */}
                {qrCodeUrl ? (
                  <div className="space-y-3">
                    <div className="flex justify-center">
                      <div className="p-3 bg-white rounded-2xl border-2 border-border shadow-sm">
                        <img 
                          src={qrCodeUrl} 
                          alt="Payment QR Code" 
                          className="w-52 h-52 object-contain"
                        />
                      </div>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleDownloadQr} 
                      className="w-full"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Download QR Code
                    </Button>
                  </div>
                ) : (
                  <div className="p-6 bg-muted rounded-2xl text-center">
                    <QrCode className="w-10 h-10 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">QR code not available. Please contact support.</p>
                  </div>
                )}

                {/* Instructions */}
                <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl">
                  <p className="text-xs text-blue-700 dark:text-blue-300 text-center leading-relaxed">
                    Scan the QR code and complete the payment using any UPI app. After payment, upload the screenshot below.
                  </p>
                </div>

                {/* Payment disclaimer */}
                <Disclaimer text="By proceeding with payment, you agree that this platform is only a facilitator. All services are executed by third-party professionals. No legal outcome is guaranteed." />

                {/* Urgent support message */}
                {isUrgent && <UrgentSupportMessage />}

                {/* Customer care call button */}
                <CustomerCarePhone />

                {/* Screenshot Upload */}
                <div className="space-y-2">
                  <Label className="text-[13px] font-medium">Upload Payment Screenshot *</Label>
                  <input
                    type="file"
                    ref={screenshotInputRef}
                    accept="image/*"
                    onChange={handleScreenshotSelect}
                    className="hidden"
                  />

                  {screenshotPreview ? (
                    <div className="space-y-2">
                      <div className="relative rounded-2xl overflow-hidden border-2 border-primary/20">
                        <img 
                          src={screenshotPreview} 
                          alt="Payment screenshot" 
                          className="w-full max-h-48 object-contain bg-muted"
                        />
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => {
                          setScreenshotFile(null);
                          setScreenshotPreview(null);
                          if (screenshotInputRef.current) screenshotInputRef.current.value = '';
                        }}
                        className="w-full"
                      >
                        <Image className="w-4 h-4 mr-2" />
                        Change Screenshot
                      </Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => screenshotInputRef.current?.click()}
                      className="w-full py-8 border-2 border-dashed border-border rounded-2xl flex flex-col items-center gap-2 hover:bg-muted/50 transition-colors"
                    >
                      <Upload className="w-8 h-8 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Tap to upload screenshot</span>
                      <span className="text-xs text-muted-foreground/60">JPG, PNG supported</span>
                    </button>
                  )}
                </div>

                {/* Submit */}
                <Button 
                  onClick={handlePaymentSubmit} 
                  disabled={!screenshotFile || submittingPayment}
                  className="w-full"
                >
                  {submittingPayment ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting...</>
                  ) : (
                    <>Submit Payment Proof</>
                  )}
                </Button>

                {!screenshotFile && (
                  <p className="text-xs text-destructive text-center">
                    Please complete payment and upload screenshot to continue.
                  </p>
                )}

                <Button variant="outline" onClick={() => setStep('confirm')} className="w-full">
                  Back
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
        {/* Global facilitator disclaimer */}
        <Disclaimer 
          text="This platform acts only as a facilitator between advocates and service providers. We do not provide legal advice or guarantee any legal outcome."
          variant="subtle"
        />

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
