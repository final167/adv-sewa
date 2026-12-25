import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { 
   ArrowLeft, Loader2, FileText, Clock, CheckCircle2, CreditCard,
   Upload, Eye, X, Building2, Copy, Image, Bell, AlertCircle, PartyPopper, RefreshCw
} from 'lucide-react';
import { format } from 'date-fns';
import { getStatusInfo } from '@/lib/orderStatusConfig';
import { UrgentSupportMessage } from '@/components/advocate/UrgentSupportMessage';
import { CustomerCarePhone } from '@/components/support/CustomerCarePhone';
import { Disclaimer } from '@/components/legal/Disclaimer';
import { RefundRequestDialog } from '@/components/advocate/RefundRequestDialog';
import { OrderTimeline } from '@/components/order/OrderTimeline';
import { ClerkRatingCard } from '@/components/order/ClerkRatingCard';

interface PaymentSetting {
  setting_key: string;
  setting_value: string;
}

const THANK_YOU_SHOWN_KEY = 'advsewa_thankyou_shown_orders';

export default function AdvocateOrderDetails() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [proofViewerOpen, setProofViewerOpen] = useState(false);
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null);
   const [showThankYouPopup, setShowThankYouPopup] = useState(false);
  const [refundDialogOpen, setRefundDialogOpen] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch order details
  const { data: order, isLoading } = useQuery({
    queryKey: ['advocate-order-details', orderId],
    queryFn: async () => {
      const { data, error } = await backend
        .from('orders')
        .select(`
          *,
          court:courts(name, code),
          work_type:work_types(name)
        `)
        .eq('id', orderId)
        .eq('advocate_id', user?.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!orderId && !!user?.id,
  });

  // Real-time subscription for this order + payment proofs
  useEffect(() => {
    if (!orderId) return;
    const channel = backend
      .channel(`order-${orderId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['advocate-order-details', orderId] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'advocate_payment_proofs' }, () => {
        queryClient.invalidateQueries({ queryKey: ['advocate-payment-proofs', orderId] });
      })
      .subscribe();
    return () => { backend.removeChannel(channel); };
  }, [orderId, queryClient]);

  // Fetch clerk proofs
  const { data: clerkProofs } = useQuery({
    queryKey: ['clerk-proofs', orderId],
    queryFn: async () => {
      const { data, error } = await backend
        .from('order_proofs')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!orderId,
  });

  // Fetch advocate payment proofs
  const { data: paymentProofs } = useQuery({
    queryKey: ['advocate-payment-proofs', orderId],
    queryFn: async () => {
      const { data, error } = await backend
        .from('advocate_payment_proofs')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!orderId,
  });

  // Fetch payment settings
  const { data: paymentSettings } = useQuery({
    queryKey: ['payment-settings'],
    queryFn: async () => {
      const { data, error } = await backend
        .from('payment_settings')
        .select('setting_key, setting_value');
      if (error) throw error;
      
      const settingsMap: Record<string, string> = {};
      data?.forEach((s: PaymentSetting) => {
        settingsMap[s.setting_key] = s.setting_value;
      });
      return settingsMap;
    },
  });

  // Cleanup file previews on unmount
  useEffect(() => {
    return () => {
      filePreviews.forEach(url => URL.revokeObjectURL(url));
    };
  }, [filePreviews]);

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Only allow 1 file for re-upload (replace old)
    setSelectedFiles([file]);
    setFilePreviews(prev => { prev.forEach(u => URL.revokeObjectURL(u)); return [URL.createObjectURL(file)]; });
  };

  const removeFile = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    setFilePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const uploadPaymentProof = useMutation({
    mutationFn: async () => {
      if (!user || !orderId || selectedFiles.length === 0) return;

      // Delete old proofs first (replace, not accumulate)
      await backend.from('advocate_payment_proofs').delete().eq('order_id', orderId);

      const file = await compressImage(selectedFiles[0]);
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/${orderId}/payment-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await backend.storage
        .from('advocate-payments')
        .upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = backend.storage
        .from('advocate-payments')
        .getPublicUrl(filePath);

      const { error: proofError } = await backend
        .from('advocate_payment_proofs')
        .insert({
          order_id: orderId,
          uploaded_by: user.id,
          file_url: publicUrl,
          file_name: file.name,
          file_type: file.type,
        });
      if (proofError) throw proofError;

      // Update order status to payment_verification_pending
      const { error: updateError } = await backend
        .from('orders')
        .update({ status: 'payment_verification_pending' as never })
        .eq('id', orderId);
      if (updateError) throw updateError;

      const shownOrders = JSON.parse(localStorage.getItem(THANK_YOU_SHOWN_KEY) || '[]');
      if (!shownOrders.includes(orderId)) {
        shownOrders.push(orderId);
        localStorage.setItem(THANK_YOU_SHOWN_KEY, JSON.stringify(shownOrders));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advocate-order-details', orderId] });
      queryClient.invalidateQueries({ queryKey: ['advocate-payment-proofs', orderId] });
      queryClient.invalidateQueries({ queryKey: ['pending-payment-orders'] });
      setPaymentDialogOpen(false);
      setSelectedFiles([]);
      filePreviews.forEach(url => URL.revokeObjectURL(url));
      setFilePreviews([]);
      setShowThankYouPopup(true);
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to upload payment proof');
    },
  });

  const handleSubmitPaymentProof = async () => {
    if (selectedFiles.length === 0) {
      toast.error('Please select at least one file');
      return;
    }
    setUploading(true);
    try {
      await uploadPaymentProof.mutateAsync();
    } finally {
      setUploading(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const viewProof = (url: string) => {
    setViewingProofUrl(url);
    setProofViewerOpen(true);
  };

  if (isLoading) {
    return (
      <BottomNav>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      </BottomNav>
    );
  }

  if (!order) {
    return (
      <BottomNav>
        <div className="p-4 max-w-md mx-auto text-center">
          <p className="text-muted-foreground">Order not found</p>
          <Button className="mt-4" onClick={() => navigate('/advocate/orders')}>
            Back to Orders
          </Button>
        </div>
      </BottomNav>
    );
  }

  const status = getStatusInfo(order.status);
  const StatusIcon = status.icon;
  const hasClerkProof = clerkProofs && clerkProofs.length > 0;
  const awaitingQuote = order.status === 'payment_pending' && !(Number(order.price) > 0);
  const canMakePayment = order.status === 'payment_pending' && !awaitingQuote;
  const existingPaymentProofCount = paymentProofs?.length || 0;
  const canReuploadPayment = order.status === 'payment_failed';
  const isPaymentLocked = order.status === 'payment_verification_pending' || order.status === 'payment_verified' || order.status === 'payment_initiated' || order.status === 'payment_received';
  const hasSubmittedPaymentProof = existingPaymentProofCount > 0 || isPaymentLocked;

  const hasUpiDetails = paymentSettings?.upi_id;
  const hasBankDetails = paymentSettings?.account_number && paymentSettings?.bank_name;
  const hasQrCode = paymentSettings?.qr_code_url;

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4 pb-28">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button 
            variant="ghost" 
            size="icon"
            onClick={() => navigate('/advocate/orders')}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold">Order Details</h1>
            <p className="text-sm text-muted-foreground font-mono">{order.order_number}</p>
          </div>
        </div>

         {/* Payment Pending Soft Reminder */}
         {(canMakePayment || canReuploadPayment) && !hasSubmittedPaymentProof && (
          <div className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
            <Bell className="h-4 w-4 text-amber-600 flex-shrink-0" />
            <p className="text-sm text-amber-800 dark:text-amber-200">
              Kindly complete your payment for this order
            </p>
          </div>
        )}

        {awaitingQuote && (
          <div className="p-4 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg space-y-1">
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-200">Waiting for quote</p>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Hamari team aapko price batayegi. Aap abhi neeche diye number par baat bhi kar sakte hain. Price set hote hi aapko notification milega aur yahin se payment kar sakte hain.
            </p>
          </div>
        )}

        {/* Order Status Card */}
        <Card>
          <CardContent className="pt-4">
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="font-medium text-lg">{order.work_type?.name}</p>
                <p className="text-muted-foreground text-sm">{order.court?.name}</p>
              </div>
              <Badge className={status.badgeClass}>
                <StatusIcon className="w-3 h-3 mr-1" />
                {status.label}
              </Badge>
            </div>

            {/* Status message */}
            {status.message && (
              <div className={`p-3 rounded-xl text-xs leading-relaxed ${status.badgeClass}`}>
                {status.message}
              </div>
            )}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-medium">₹{Number(order.price)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created</span>
                <span>{format(new Date(order.created_at), 'dd MMM yyyy, hh:mm a')}</span>
              </div>
              {order.is_urgent && (
                <Badge variant="destructive" className="mt-2">Urgent</Badge>
              )}
            </div>

            {order.description && (
              <div className="mt-4 p-3 bg-muted rounded-lg">
                <p className="text-sm">{order.description}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <OrderTimeline
          status={order.status}
          createdAt={order.created_at}
          assignedAt={order.assigned_at}
          completedAt={order.completed_at}
        />

        <ClerkRatingCard
          orderId={order.id}
          advocateId={order.advocate_id}
          clerkId={order.clerk_id ?? null}
          status={order.status}
        />

        {/* Clerk Work Proof Section */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Work Proof from Clerk
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hasClerkProof ? (
              <div className="space-y-2">
                {clerkProofs.map((proof) => (
                  <div 
                    key={proof.id} 
                    className="flex items-center justify-between p-2 bg-muted rounded-lg"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Image className="w-4 h-4 flex-shrink-0" />
                      <span className="text-sm truncate">{proof.file_name}</span>
                    </div>
                    <Button 
                      size="sm" 
                      variant="ghost"
                      onClick={() => viewProof(proof.file_url)}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
                {clerkProofs[0]?.notes && (
                  <p className="text-sm text-muted-foreground mt-2 p-2 bg-muted/50 rounded">
                    Note: {clerkProofs[0].notes}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Waiting for clerk to upload work proof</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Urgent Order Support Message */}
        {order.is_urgent && ['payment_pending', 'payment_verification_pending', 'payment_failed'].includes(order.status) && (
          <UrgentSupportMessage />
        )}

        {/* Customer care for payment pending/verification */}
        {['payment_pending', 'payment_verification_pending', 'payment_failed'].includes(order.status) && (
          <CustomerCarePhone />
        )}

        {/* Payment Section */}
        {(canMakePayment || canReuploadPayment || isPaymentLocked) && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Payment
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Payment Failed - Re-upload message */}
              {order.status === 'payment_failed' && (
                <div className="p-3 bg-red-50 dark:bg-red-950/20 rounded-lg border border-red-200 dark:border-red-800">
                  <p className="text-sm font-medium text-red-800 dark:text-red-200">
                    Payment verification failed. Please upload a valid screenshot.
                  </p>
                </div>
              )}

              {/* Payment Proofs Uploaded */}
              {paymentProofs && paymentProofs.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Your Payment Proof</p>
                  {paymentProofs.map((proof) => (
                    <div 
                      key={proof.id} 
                      className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                        <span className="text-sm truncate">{proof.file_name}</span>
                      </div>
                      <Button 
                        size="sm" 
                        variant="ghost"
                        onClick={() => viewProof(proof.file_url)}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Payment Status Messages */}
              {order.status === 'payment_verification_pending' && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <div>
                    <span className="text-sm font-medium text-amber-800 dark:text-amber-200 block">
                      Payment submitted. Verification may take 4–8 hours.
                    </span>
                  </div>
                </div>
              )}

              {order.status === 'payment_initiated' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-800">
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                    <div>
                      <span className="text-sm font-medium text-green-800 dark:text-green-200 block">
                        Thanks for making the payment!
                      </span>
                      <span className="text-xs text-green-700 dark:text-green-300">
                        Payment verification pending
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {order.status === 'payment_received' && (
                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-800">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-800 dark:text-green-200">
                    Payment verified successfully
                  </span>
                </div>
              )}

              {/* Note about locked status */}
              {isPaymentLocked && (
                <p className="text-xs text-muted-foreground text-center">
                  Payment proof cannot be modified after submission.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Waiting for Work */}
        {['pending', 'assigned', 'in_process'].includes(order.status) && (
          <Card>
            <CardContent className="py-6 text-center">
              <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {order.status === 'pending' && 'Waiting for clerk assignment'}
                {order.status === 'assigned' && 'Clerk assigned, work not started yet'}
                {order.status === 'in_process' && 'Work in progress by clerk'}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Refund Section */}
        {(() => {
          // Refund requests are temporarily hidden (planned for a later phase).
          const canRequestRefund = false;
          const refundInProgress = ['refund_pending', 'refund_approved', 'refund_rejected', 'refunded'].includes(order.status);
          const clerkAssignedAndPaid = !!order.clerk_id && !refundInProgress;

          if (canRequestRefund) {
            return (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <RefreshCw className="w-4 h-4" />
                    Need a Refund?
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    A refund can be requested before a clerk is assigned to your order.
                  </p>
                  <Button
                    variant="outline"
                    className="w-full border-destructive text-destructive hover:bg-destructive/10"
                    onClick={() => setRefundDialogOpen(true)}
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Cancel Order & Request Refund
                  </Button>
                </CardContent>
              </Card>
            );
          }
          if (clerkAssignedAndPaid && ['clerk_assigned', 'work_in_progress', 'work_delayed', 'assigned', 'in_process'].includes(order.status)) {
            return (
              <Card>
                <CardContent className="py-4 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-muted-foreground">
                    Work has already been assigned. Please contact support for assistance.
                  </p>
                </CardContent>
              </Card>
            );
          }
          return null;
        })()}

        {/* Payment Dialog */}
        <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Make Payment</DialogTitle>
              <DialogDescription>
                Pay ₹{Number(order.price)} for {order.work_type?.name}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Payment Instructions */}
              <div className="space-y-3">
                {/* QR Code - Primary Payment Method */}
                {hasQrCode && (
                  <div className="flex flex-col items-center p-4 bg-muted rounded-lg">
                    <h3 className="text-lg font-semibold mb-1">Make Your Payment</h3>
                    <p className="text-sm text-muted-foreground mb-4">Scan the QR code to complete payment</p>
                    <img 
                      src={paymentSettings.qr_code_url} 
                      alt="Payment QR Code" 
                      className="w-48 h-48 object-contain rounded-lg border bg-white"
                    />
                    <p className="text-sm font-medium mt-3">Amount: ₹{Number(order.price)}</p>
                  </div>
                )}

                {hasUpiDetails && (
                  <div className="p-3 bg-muted rounded-lg">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-muted-foreground text-xs mb-1">UPI ID</p>
                        <p className="font-medium">{paymentSettings.upi_id}</p>
                      </div>
                      <Button 
                        variant="ghost" 
                        size="icon"
                        onClick={() => copyToClipboard(paymentSettings.upi_id, 'UPI ID')}
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                )}

                {hasBankDetails && (
                  <div className="p-3 bg-muted rounded-lg space-y-2 text-sm">
                    <div className="flex items-center gap-2 mb-2">
                      <Building2 className="w-4 h-4 text-muted-foreground" />
                      <span className="text-muted-foreground">Bank Transfer</span>
                    </div>
                    {paymentSettings.account_holder && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Name:</span>
                        <span className="font-medium">{paymentSettings.account_holder}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Bank:</span>
                      <span className="font-medium">{paymentSettings.bank_name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">A/C No:</span>
                      <div className="flex items-center gap-1">
                        <span className="font-medium">{paymentSettings.account_number}</span>
                        <Button 
                          variant="ghost" 
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => copyToClipboard(paymentSettings.account_number, 'Account number')}
                        >
                          <Copy className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    {paymentSettings.ifsc_code && (
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">IFSC:</span>
                        <div className="flex items-center gap-1">
                          <span className="font-medium">{paymentSettings.ifsc_code}</span>
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => copyToClipboard(paymentSettings.ifsc_code, 'IFSC code')}
                          >
                            <Copy className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!hasUpiDetails && !hasBankDetails && !hasQrCode && (
                  <p className="text-center text-muted-foreground py-4">
                    Payment details not configured. Contact admin.
                  </p>
                )}
              </div>

              {/* File Upload Section */}
              <div className="space-y-3 pt-4 border-t">
                <p className="text-sm font-medium">
                  Upload Payment Screenshot
                </p>
                
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {/* File Previews */}
                {filePreviews.length > 0 && (
                  <div className="space-y-2">
                    {filePreviews.map((preview, index) => (
                      <div key={index} className="relative">
                        <img 
                          src={preview} 
                          alt={`Preview ${index + 1}`}
                          className="w-full h-32 object-contain rounded-lg border bg-muted"
                        />
                        <Button
                          variant="destructive"
                          size="icon"
                          className="absolute top-1 right-1 h-6 w-6"
                          onClick={() => removeFile(index)}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {selectedFiles.length === 0 && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Select Screenshot
                  </Button>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setPaymentDialogOpen(false);
                  setSelectedFiles([]);
                  filePreviews.forEach(url => URL.revokeObjectURL(url));
                  setFilePreviews([]);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitPaymentProof}
                disabled={uploading || selectedFiles.length === 0}
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Submit Proof
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Proof Viewer Dialog */}
        <Dialog open={proofViewerOpen} onOpenChange={setProofViewerOpen}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>View Proof</DialogTitle>
            </DialogHeader>
            {viewingProofUrl && (
              viewingProofUrl.endsWith('.pdf') ? (
                <iframe 
                  src={viewingProofUrl} 
                  className="w-full h-[70vh]"
                  title="Proof document"
                />
              ) : (
                <img 
                  src={viewingProofUrl} 
                  alt="Proof"
                  className="w-full max-h-[70vh] object-contain"
                />
              )
            )}
          </DialogContent>
        </Dialog>

        {/* Order detail disclaimer */}
        <Disclaimer 
          text="Disclaimer: This platform is not a law firm. We only facilitate service requests between users and professionals." 
          className="mx-4 mb-4"
        />

        {/* Sticky PAY NOW Button - also for payment_failed re-upload */}
         {((canMakePayment && !hasSubmittedPaymentProof) || canReuploadPayment) && (
          <div className="fixed bottom-20 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pointer-events-none z-40">
            <div className="max-w-md mx-auto pointer-events-auto">
              <Button 
                size="lg"
                className="w-full bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-lg"
                onClick={() => setPaymentDialogOpen(true)}
              >
                <CreditCard className="w-5 h-5 mr-2" />
                {canReuploadPayment ? 'RE-UPLOAD PAYMENT PROOF' : `PAY NOW - ₹${Number(order.price)}`}
              </Button>
            </div>
          </div>
        )}

         {/* Thank You Popup - Shows only once per order */}
         <Dialog open={showThankYouPopup} onOpenChange={setShowThankYouPopup}>
           <DialogContent className="text-center">
             <DialogHeader>
               <div className="flex justify-center mb-4">
                 <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                   <PartyPopper className="w-8 h-8 text-green-600" />
                 </div>
               </div>
               <DialogTitle className="text-xl">Thank You!</DialogTitle>
               <DialogDescription className="text-base">
                 Thank you for making the payment. Your payment proof has been submitted and is now pending verification.
               </DialogDescription>
             </DialogHeader>
             <DialogFooter className="sm:justify-center">
               <Button onClick={() => setShowThankYouPopup(false)}>
                 Got it!
               </Button>
             </DialogFooter>
           </DialogContent>
         </Dialog>

        <RefundRequestDialog
          open={refundDialogOpen}
          onOpenChange={setRefundDialogOpen}
          orderId={order.id}
          userId={user!.id}
          orderNumber={order.order_number}
          amount={Number(order.price)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['advocate-order-details', orderId] });
          }}
        />
      </div>
    </BottomNav>
  );
}
