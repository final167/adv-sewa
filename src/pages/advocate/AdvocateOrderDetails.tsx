import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { toast } from 'sonner';
import { 
  ArrowLeft, Loader2, FileText, Clock, CheckCircle2, CreditCard, 
  Upload, Eye, X, QrCode, Building2, Copy, Image, AlertCircle, AlertTriangle
} from 'lucide-react';
import { format, addHours, differenceInHours, differenceInMinutes } from 'date-fns';

const PAYMENT_DEADLINE_HOURS = 48;

interface PaymentSetting {
  setting_key: string;
  setting_value: string;
}

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
  assigned: { label: 'Assigned', color: 'bg-blue-100 text-blue-800', icon: FileText },
  in_process: { label: 'In Process', color: 'bg-purple-100 text-purple-800', icon: FileText },
  proof_uploaded: { label: 'Proof Uploaded', color: 'bg-indigo-100 text-indigo-800', icon: FileText },
  completed: { label: 'Completed', color: 'bg-green-100 text-green-800', icon: CheckCircle2 },
  payment_initiated: { label: 'Payment Verification Pending', color: 'bg-orange-100 text-orange-800', icon: CreditCard },
  payment_received: { label: 'Payment Received', color: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
};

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
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0 });
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch order details
  const { data: order, isLoading } = useQuery({
    queryKey: ['advocate-order-details', orderId],
    queryFn: async () => {
      const { data, error } = await supabase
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

  // Fetch clerk proofs
  const { data: clerkProofs } = useQuery({
    queryKey: ['clerk-proofs', orderId],
    queryFn: async () => {
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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

  // Countdown timer for payment deadline
  useEffect(() => {
    if (!order?.completed_at || order.status !== 'proof_uploaded') return;

    const updateCountdown = () => {
      const deadline = addHours(new Date(order.completed_at), PAYMENT_DEADLINE_HOURS);
      const now = new Date();
      const hoursRemaining = Math.max(0, differenceInHours(deadline, now));
      const minutesRemaining = Math.max(0, differenceInMinutes(deadline, now) % 60);
      setCountdown({ hours: hoursRemaining, minutes: minutesRemaining });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);
    return () => clearInterval(interval);
  }, [order?.completed_at, order?.status]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const existingCount = paymentProofs?.length || 0;
    const remainingSlots = 2 - existingCount;
    
    if (remainingSlots <= 0) {
      toast.error('Maximum 2 payment proofs allowed per order');
      return;
    }

    const newFiles = Array.from(files).slice(0, remainingSlots - selectedFiles.length);
    
    if (selectedFiles.length + newFiles.length > remainingSlots) {
      toast.error(`You can only upload ${remainingSlots} more file(s)`);
      return;
    }

    // Create previews
    const newPreviews = newFiles.map(file => URL.createObjectURL(file));
    
    setSelectedFiles(prev => [...prev, ...newFiles]);
    setFilePreviews(prev => [...prev, ...newPreviews]);
  };

  const removeFile = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    setFilePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const uploadPaymentProof = useMutation({
    mutationFn: async () => {
      if (!user || !orderId || selectedFiles.length === 0) return;

      const uploadPromises = selectedFiles.map(async (file) => {
        const fileExt = file.name.split('.').pop();
        const filePath = `${user.id}/${orderId}/${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('advocate-payments')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('advocate-payments')
          .getPublicUrl(filePath);

        // Insert payment proof record
        const { error: proofError } = await supabase
          .from('advocate_payment_proofs')
          .insert({
            order_id: orderId,
            uploaded_by: user.id,
            file_url: publicUrl,
            file_name: file.name,
            file_type: file.type,
          });

        if (proofError) throw proofError;
      });

      await Promise.all(uploadPromises);

      // Update order status to payment_initiated
      const { error: updateError } = await supabase
        .from('orders')
        .update({ status: 'payment_initiated' })
        .eq('id', orderId);

      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advocate-order-details', orderId] });
      queryClient.invalidateQueries({ queryKey: ['advocate-payment-proofs', orderId] });
      setPaymentDialogOpen(false);
      setSelectedFiles([]);
      filePreviews.forEach(url => URL.revokeObjectURL(url));
      setFilePreviews([]);
      toast.success('Payment proof uploaded successfully');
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

  const status = statusConfig[order.status] || statusConfig.pending;
  const StatusIcon = status.icon;
  const hasClerkProof = clerkProofs && clerkProofs.length > 0;
  const canMakePayment = order.status === 'proof_uploaded' && hasClerkProof;
  const existingPaymentProofCount = paymentProofs?.length || 0;
  // Lock re-upload once payment proof is submitted (unless admin rejects)
  const canUploadMore = order.status === 'proof_uploaded' && existingPaymentProofCount < 2;
  const isPaymentLocked = order.status === 'payment_initiated' || order.status === 'payment_received';
  const isUrgentCountdown = countdown.hours < 12;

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

        {/* Payment Pending Warning Banner */}
        {canMakePayment && (
          <Alert variant="destructive" className={`border-2 ${isUrgentCountdown ? 'border-red-500 bg-red-50 dark:bg-red-950/30' : 'border-orange-500 bg-orange-50 dark:bg-orange-950/30'}`}>
            <AlertTriangle className="h-5 w-5" />
            <AlertTitle className="text-base font-semibold">
              Payment Pending – Complete payment to proceed
            </AlertTitle>
            <AlertDescription className="mt-2 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4" />
                <span className="font-medium">
                  Time remaining: {countdown.hours}h {countdown.minutes}m
                </span>
              </div>
              {isUrgentCountdown && (
                <p className="text-sm font-medium text-red-700 dark:text-red-300">
                  ⚠️ Complete payment urgently to avoid delays!
                </p>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Order Status Card */}
        <Card>
          <CardContent className="pt-4">
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="font-medium text-lg">{order.work_type?.name}</p>
                <p className="text-muted-foreground text-sm">{order.court?.name}</p>
              </div>
              <Badge className={status.color}>
                <StatusIcon className="w-3 h-3 mr-1" />
                {status.label}
              </Badge>
            </div>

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

        {/* Payment Section */}
        {(canMakePayment || order.status === 'payment_initiated' || order.status === 'payment_received') && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Payment
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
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
              {order.status === 'payment_initiated' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg border border-orange-200 dark:border-orange-800">
                    <Clock className="w-4 h-4 text-orange-600" />
                    <span className="text-sm text-orange-800 dark:text-orange-200">
                      Payment verification pending from admin
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Your payment proof has been submitted. Re-upload is locked until admin review.
                  </p>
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
                {hasQrCode && (
                  <div className="flex flex-col items-center p-4 bg-muted rounded-lg">
                    <QrCode className="w-5 h-5 mb-2 text-muted-foreground" />
                    <img 
                      src={paymentSettings.qr_code_url} 
                      alt="Payment QR Code" 
                      className="w-40 h-40 object-contain rounded-lg border"
                    />
                    <p className="text-xs text-muted-foreground mt-2">Scan to pay</p>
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
                  Upload Payment Screenshot (Max 2 files)
                </p>
                
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,.pdf"
                  multiple
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {/* File Previews */}
                {filePreviews.length > 0 && (
                  <div className="space-y-2">
                    {filePreviews.map((preview, index) => (
                      <div key={index} className="relative">
                        {selectedFiles[index]?.type?.startsWith('image/') ? (
                          <img 
                            src={preview} 
                            alt={`Preview ${index + 1}`}
                            className="w-full h-32 object-contain rounded-lg border bg-muted"
                          />
                        ) : (
                          <div className="w-full h-16 flex items-center justify-center rounded-lg border bg-muted">
                            <FileText className="w-6 h-6 mr-2" />
                            <span className="text-sm truncate">{selectedFiles[index]?.name}</span>
                          </div>
                        )}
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

                {selectedFiles.length < (2 - existingPaymentProofCount) && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Select File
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

        {/* Sticky PAY NOW Button */}
        {canMakePayment && (
          <div className="fixed bottom-20 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pointer-events-none z-40">
            <div className="max-w-md mx-auto pointer-events-auto">
              <Button 
                size="lg"
                className="w-full bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-lg"
                onClick={() => setPaymentDialogOpen(true)}
              >
                <CreditCard className="w-5 h-5 mr-2" />
                PAY NOW - ₹{Number(order.price)}
              </Button>
            </div>
          </div>
        )}
      </div>
    </BottomNav>
  );
}
