import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { 
  FileText, Eye, CheckCircle2, Clock, CreditCard, 
  User, Image, Loader2, Wallet, AlertCircle, XCircle, Upload, ShieldCheck
} from 'lucide-react';
import { format } from 'date-fns';
import type { Database } from '@/integrations/supabase/types';
import { getStatusInfo } from '@/lib/orderStatusConfig';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
}

interface AdminOrderDetailsDialogProps {
  order: Order | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => void;
}

export function AdminOrderDetailsDialog({ 
  order, 
  open, 
  onOpenChange, 
  onRefresh 
}: AdminOrderDetailsDialogProps) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState<string | null>(null);
  const [proofViewerOpen, setProofViewerOpen] = useState(false);
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null);
  const [uploadingAdminProof, setUploadingAdminProof] = useState(false);
  const adminProofInputRef = useRef<HTMLInputElement>(null);

  // Fetch clerk work proofs
  const { data: clerkProofs } = useQuery({
    queryKey: ['admin-clerk-proofs', order?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_proofs')
        .select('*')
        .eq('order_id', order?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!order?.id && open,
  });

  // Fetch advocate payment proofs
  const { data: paymentProofs } = useQuery({
    queryKey: ['admin-payment-proofs', order?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('advocate_payment_proofs')
        .select('*')
        .eq('order_id', order?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!order?.id && open,
  });

  const updateOrderStatus = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: OrderStatus }) => {
      setLoading(status);
      const updateData: Record<string, unknown> = { status };
      if (status === 'order_closed') {
        updateData.completed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('orders')
        .update(updateData)
        .eq('id', orderId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onRefresh();
      toast.success('Order status updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSettled: () => {
      setLoading(null);
    },
  });

  const markClerkPaymentReceived = useMutation({
    mutationFn: async (orderId: string) => {
      setLoading('clerk_payment');
      const { error } = await supabase
        .from('orders')
        .update({ clerk_payment_received: true })
        .eq('id', orderId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onRefresh();
      toast.success('Clerk payment marked as received');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSettled: () => {
      setLoading(null);
    },
  });

  const viewProof = (url: string) => {
    setViewingProofUrl(url);
    setProofViewerOpen(true);
  };

  const handleAdminProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !order) return;

    setUploadingAdminProof(true);
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `admin-clerk-proofs/${order.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('admin-assets')
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('admin-assets')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('orders')
        .update({ admin_payment_proof_url: publicUrl })
        .eq('id', order.id);
      if (updateError) throw updateError;

      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onRefresh();
      toast.success('Payment proof to clerk uploaded');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Upload failed';
      toast.error(msg);
    } finally {
      setUploadingAdminProof(false);
    }
  };

  if (!order) return null;

  const hasClerkProof = clerkProofs && clerkProofs.length > 0;
  const hasPaymentProof = paymentProofs && paymentProofs.length > 0;
  const statusInfo = getStatusInfo(order.status);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Order Details
              <Badge className="font-mono">{order.order_number}</Badge>
            </DialogTitle>
            <DialogDescription>
              {order.work_type?.name} • {order.court?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Order Info */}
            <Card>
              <CardContent className="pt-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Status</span>
                  <Badge className={statusInfo.badgeClass}>{statusInfo.label}</Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-medium">₹{Number(order.price)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Created</span>
                  <span>{format(new Date(order.created_at), 'dd MMM yyyy, hh:mm a')}</span>
                </div>
                {order.is_urgent && (
                  <Badge variant="destructive">Urgent Order</Badge>
                )}
              </CardContent>
            </Card>

            {/* Clerk Work Proof */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Clerk Work Proof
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
                          <div className="min-w-0">
                            <span className="text-sm truncate block">{proof.file_name}</span>
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(proof.created_at), 'dd MMM yyyy, hh:mm a')}
                            </span>
                          </div>
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => viewProof(proof.file_url)}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                      </div>
                    ))}
                    {clerkProofs[0]?.notes && (
                      <p className="text-sm text-muted-foreground p-2 bg-muted/50 rounded">
                        Note: {clerkProofs[0].notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-4 text-muted-foreground">
                    <Clock className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No work proof uploaded yet</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Advocate Payment Proof */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="w-4 h-4" />
                  Advocate Payment Proof
                </CardTitle>
              </CardHeader>
              <CardContent>
                {hasPaymentProof ? (
                  <div className="space-y-2">
                    {paymentProofs.map((proof) => (
                      <div 
                        key={proof.id} 
                        className="flex items-center justify-between p-2 bg-muted rounded-lg"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Image className="w-4 h-4 flex-shrink-0" />
                          <div className="min-w-0">
                            <span className="text-sm truncate block">{proof.file_name}</span>
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(proof.created_at), 'dd MMM yyyy, hh:mm a')}
                            </span>
                          </div>
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => viewProof(proof.file_url)}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4 text-muted-foreground">
                    <AlertCircle className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No payment proof uploaded yet</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Admin Actions */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <User className="w-4 h-4" />
                  Admin Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Status-based actions */}
                
                {/* Work completed → under_review or order_closed */}
                {order.status === 'work_completed' && (
                  <div className="flex gap-2">
                    <Button 
                      className="flex-1"
                      onClick={() => updateOrderStatus.mutate({ orderId: order.id, status: 'under_review' })}
                      disabled={loading !== null}
                    >
                      {loading === 'under_review' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Eye className="w-4 h-4 mr-2" />}
                      Mark Under Review
                    </Button>
                    <Button 
                      variant="outline"
                      className="flex-1"
                      onClick={() => updateOrderStatus.mutate({ orderId: order.id, status: 'order_closed' })}
                      disabled={loading !== null}
                    >
                      {loading === 'order_closed' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                      Close Order
                    </Button>
                  </div>
                )}

                {/* Under review → order_closed */}
                {order.status === 'under_review' && (
                  <Button 
                    className="w-full"
                    onClick={() => updateOrderStatus.mutate({ orderId: order.id, status: 'order_closed' })}
                    disabled={loading !== null}
                  >
                    {loading === 'order_closed' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                    Close Order
                  </Button>
                )}

                {/* Mark Clerk Payment Received */}
                {['order_closed', 'work_completed', 'under_review', 'payment_received', 'completed'].includes(order.status) && !order.clerk_payment_received && (
                  <Button 
                    variant="outline"
                    className="w-full"
                    onClick={() => markClerkPaymentReceived.mutate(order.id)}
                    disabled={loading !== null}
                  >
                    {loading === 'clerk_payment' ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Wallet className="w-4 h-4 mr-2" />
                    )}
                    Mark Clerk Payment Received
                  </Button>
                )}

                {/* Payment Status Indicators */}
                {order.status === 'payment_verified' && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800">
                    <ShieldCheck className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-800 dark:text-green-200">
                      Payment verified — ready for clerk assignment
                    </span>
                  </div>
                )}

                {order.clerk_payment_received && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm text-emerald-800 dark:text-emerald-200">
                      Clerk payment marked as received
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Admin → Clerk Payment Proof */}
            {['order_closed', 'work_completed', 'under_review', 'payment_received', 'completed'].includes(order.status) && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    Clerk Payment Proof
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {order.admin_payment_proof_url ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2 bg-muted rounded-lg">
                        <div className="flex items-center gap-2">
                          <Image className="w-4 h-4 flex-shrink-0" />
                          <span className="text-sm">Payment proof uploaded</span>
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => viewProof(order.admin_payment_proof_url!)}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="w-full"
                        onClick={() => adminProofInputRef.current?.click()}
                        disabled={uploadingAdminProof}
                      >
                        {uploadingAdminProof ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                        Replace Proof
                      </Button>
                    </div>
                  ) : (
                    <Button 
                      variant="outline" 
                      className="w-full"
                      onClick={() => adminProofInputRef.current?.click()}
                      disabled={uploadingAdminProof}
                    >
                      {uploadingAdminProof ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                      Upload Clerk Payment Proof
                    </Button>
                  )}
                  <input
                    type="file"
                    ref={adminProofInputRef}
                    accept="image/*"
                    onChange={handleAdminProofUpload}
                    className="hidden"
                  />
                </CardContent>
              </Card>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Proof Viewer */}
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
    </>
  );
}
