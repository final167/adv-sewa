import { useState, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/integrations/firebase/backend';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { 
  FileText, Eye, CheckCircle2, Clock, CreditCard, 
  User, Image, Loader2, Wallet, AlertCircle, Upload, ShieldCheck,
  XCircle, UserCheck, Building2, Briefcase, Phone, Hash
} from 'lucide-react';
import { format } from 'date-fns';
import type { Database } from '@/integrations/firebase/types';
import { getStatusInfo } from '@/lib/orderStatusConfig';
import { logActivity } from '@/lib/activityLog';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  instructions?: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  platform_fee?: number;
  total_amount?: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  contact_number?: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
  advocate_name?: string;
  advocate_phone?: string;
  clerk_name?: string;
  clerk_phone?: string;
  completed_at?: string | null;
}


interface AdminOrderDetailsDialogProps {
  order: Order | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => void;
}

export function AdminOrderDetailsDialog({ order, open, onOpenChange, onRefresh }: AdminOrderDetailsDialogProps) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState<string | null>(null);
  const [proofViewerOpen, setProofViewerOpen] = useState(false);
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null);
  const [uploadingAdminProof, setUploadingAdminProof] = useState(false);
  const adminProofInputRef = useRef<HTMLInputElement>(null);

  // Real-time subscription for this specific order
  useEffect(() => {
    if (!order?.id || !open) return;
    const channel = backend
      .channel(`admin-order-detail-${order.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${order.id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['admin-order-live', order.id] });
        onRefresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'advocate_payment_proofs' }, () => {
        queryClient.invalidateQueries({ queryKey: ['admin-payment-proofs', order.id] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_proofs' }, () => {
        queryClient.invalidateQueries({ queryKey: ['admin-clerk-proofs', order.id] });
      })
      .subscribe();
    return () => { backend.removeChannel(channel); };
  }, [order?.id, open, queryClient, onRefresh]);

  // Fetch live order data
  const { data: liveOrder } = useQuery({
    queryKey: ['admin-order-live', order?.id],
    queryFn: async () => {
      const { data, error } = await backend
        .from('orders')
        .select('*, court:courts(name), work_type:work_types(name)')
        .eq('id', order!.id)
        .single();
      if (error) throw error;
      return { ...data, advocate_name: order?.advocate_name, advocate_phone: order?.advocate_phone, clerk_name: order?.clerk_name, clerk_phone: order?.clerk_phone } as Order;
    },
    enabled: !!order?.id && open,
  });

  // Fetch clerk work proofs
  const { data: clerkProofs } = useQuery({
    queryKey: ['admin-clerk-proofs', order?.id],
    queryFn: async () => {
      const { data, error } = await backend.from('order_proofs').select('*').eq('order_id', order!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!order?.id && open,
  });

  // Fetch advocate payment proofs
  const { data: paymentProofs } = useQuery({
    queryKey: ['admin-payment-proofs', order?.id],
    queryFn: async () => {
      const { data, error } = await backend.from('advocate_payment_proofs').select('*').eq('order_id', order!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!order?.id && open,
  });

  // Fetch verified clerks for assignment
  const { data: verifiedClerks } = useQuery({
    queryKey: ['verified-clerks-for-assign'],
    queryFn: async () => {
      const { data: clerkRoles } = await backend.from('user_roles').select('user_id').eq('role', 'clerk');
      if (!clerkRoles?.length) return [];
      const clerkIds = clerkRoles.map(r => r.user_id);
      const { data: profiles } = await backend.from('profiles').select('user_id, full_name, phone_number, verification_status').in('user_id', clerkIds).eq('verification_status', 'verified');
      return profiles || [];
    },
    enabled: open,
  });

  const [selectedClerkId, setSelectedClerkId] = useState('');
  const [quoteInput, setQuoteInput] = useState('');
  const [quoteMode, setQuoteMode] = useState<'page' | 'fixed'>('page');
  const [quotePages, setQuotePages] = useState('');
  const [quoteRate, setQuoteRate] = useState('');
  const [confirmAction, setConfirmAction] = useState<'verify' | 'reject' | null>(null);

  const currentOrder = liveOrder || order;
  if (!currentOrder) return null;

  const statusInfo = getStatusInfo(currentOrder.status);
  const hasClerkProof = clerkProofs && clerkProofs.length > 0;
  const hasPaymentProof = paymentProofs && paymentProofs.length > 0;
  const isPaymentVerificationPending = currentOrder.status === 'payment_verification_pending';
  const canAssignClerk = currentOrder.status === 'payment_verified';

  const needsQuote = currentOrder.status === 'payment_pending' && !(Number(currentOrder.price) > 0);

  const handleSetPrice = async () => {
    const amount = quoteMode === 'page'
      ? Math.round(Number(quotePages) * Number(quoteRate))
      : Math.round(Number(quoteInput));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid price.');
      return;
    }
    const { data: cs } = await backend.from('payment_settings').select('setting_value').eq('setting_key', 'commission_percent').maybeSingle();
    const pct = parseFloat(cs?.setting_value ?? '18');
    const rate = Number.isFinite(pct) ? pct / 100 : 0.18;
    const fee = Math.round(amount * rate * 100) / 100;
    if (await handleAction('set_price', { price: amount, total_amount: amount, platform_fee: fee })) {
      setQuoteInput('');
      setQuotePages('');
      setQuoteRate('');
      toast.success(`Price set to ₹${amount}. Advocate notified.`);
    }
  };

  // Actions
  const handleAction = async (action: string, updateData: Record<string, unknown>) => {
    setLoading(action);
    try {
      const { error } = await backend.from('orders').update(updateData).eq('id', currentOrder.id);
      if (error) throw error;
      void logActivity('order_' + action, `Order ${currentOrder.order_number}: ${action.replace(/_/g, ' ')}${typeof updateData.status === 'string' ? ' (' + updateData.status + ')' : ''}`, { type: 'order', id: currentOrder.id });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-order-live', currentOrder.id] });
      onRefresh();
      return true;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
      return false;
    } finally {
      setLoading(null);
    }
  };

  const handleVerifyPayment = async () => {
    if (await handleAction('verify', { status: 'payment_verified' }))
      toast.success('Payment verified successfully');
    setConfirmAction(null);
  };

  const handleRejectPayment = async () => {
    setLoading('reject');
    try {
      await backend.from('advocate_payment_proofs').delete().eq('order_id', currentOrder.id);
      const { error } = await backend.from('orders').update({ status: 'payment_failed' as never }).eq('id', currentOrder.id);
      if (error) throw error;
      void logActivity('order_reject', `Order ${currentOrder.order_number}: payment rejected`, { type: 'order', id: currentOrder.id });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-payment-proofs', currentOrder.id] });
      onRefresh();
      toast.success('Payment rejected. Advocate can re-upload.');
    } catch { toast.error('Failed to reject payment'); }
    finally { setLoading(null); setConfirmAction(null); }
  };

  const handleAssignClerk = async () => {
    if (!selectedClerkId) { toast.error('Select a clerk first'); return; }
    if (await handleAction('assign', { clerk_id: selectedClerkId, status: 'clerk_assigned', assigned_at: new Date().toISOString() })) {
      toast.success('Clerk assigned successfully');
      setSelectedClerkId('');
    }
  };

  const handleStatusChange = async (newStatus: OrderStatus) => {
    const extra: Record<string, unknown> = { status: newStatus };
    if (newStatus === 'order_closed') extra.completed_at = new Date().toISOString();
    if (await handleAction(newStatus, extra))
      toast.success('Status updated');
  };

  const handleMarkClerkPaid = async () => {
    if (await handleAction('clerk_paid', { clerk_payment_received: true }))
      toast.success('Clerk payment marked as received');
  };

  const handleAdminProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAdminProof(true);
    try {
      const filePath = `admin-clerk-proofs/${currentOrder.id}/${Date.now()}.${file.name.split('.').pop()}`;
      const { error: uploadError } = await backend.storage.from('admin-assets').upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = backend.storage.from('admin-assets').getPublicUrl(filePath);
      await handleAction('admin_proof', { admin_payment_proof_url: publicUrl });
      toast.success('Clerk payment proof uploaded');
    } catch (err: unknown) { toast.error(err instanceof Error ? err.message : 'Upload failed'); }
    finally { setUploadingAdminProof(false); }
  };

  const viewProof = (url: string) => { setViewingProofUrl(url); setProofViewerOpen(true); };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Order Details
              <Badge className="font-mono">{currentOrder.order_number}</Badge>
            </DialogTitle>
            <DialogDescription>Complete order overview with all details</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">

            {/* SECTION 1: Advocate Details */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <User className="w-4 h-4" />
                  Advocate Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{currentOrder.advocate_name?.startsWith('Adv.') ? currentOrder.advocate_name : `Adv. ${currentOrder.advocate_name || 'Unknown'}`}</span>
                </div>
                {currentOrder.advocate_phone && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> Mobile</span>
                    <span className="font-mono">{currentOrder.advocate_phone}</span>
                  </div>
                )}
                {currentOrder.contact_number && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-border">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> Contact for this Order</span>
                      <span className="font-mono">{currentOrder.contact_number}</span>
                    </div>
                    <a href={`tel:${currentOrder.contact_number}`} className="w-full">
                      <Button size="sm" className="w-full bg-green-600 hover:bg-green-700">
                        <Phone className="w-4 h-4 mr-1" /> Call Advocate
                      </Button>
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>


            {/* SECTION 2: Order Details */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Briefcase className="w-4 h-4" />
                  Order Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Status</span>
                  <Badge className={statusInfo.badgeClass}>{statusInfo.label}</Badge>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground flex items-center gap-1"><Building2 className="w-3 h-3" /> Court</span>
                  <span className="font-medium">{currentOrder.court?.name || '—'}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Work Type</span>
                  <span className="font-medium">{currentOrder.work_type?.name || '—'}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground flex items-center gap-1"><Hash className="w-3 h-3" /> Order #</span>
                  <span className="font-mono">{currentOrder.order_number}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-medium">₹{Number(currentOrder.price)}</span>
                </div>
                {needsQuote && (
                  <div className="p-3 rounded-lg border border-blue-200 bg-blue-50 space-y-2">
                    <p className="text-sm font-medium text-blue-800">Quote needed. Talk to the advocate, then set the price.</p>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant={quoteMode === 'page' ? 'default' : 'outline'} onClick={() => setQuoteMode('page')}>Per page</Button>
                      <Button type="button" size="sm" variant={quoteMode === 'fixed' ? 'default' : 'outline'} onClick={() => setQuoteMode('fixed')}>Fixed price</Button>
                    </div>
                    {quoteMode === 'page' ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <Input type="number" inputMode="numeric" min={1} placeholder="Pages" value={quotePages} onChange={(e) => setQuotePages(e.target.value)} />
                          <Input type="number" inputMode="numeric" min={1} placeholder="₹ per page" value={quoteRate} onChange={(e) => setQuoteRate(e.target.value)} />
                        </div>
                        <p className="text-sm text-blue-800">
                          Total: ₹{Math.round(Number(quotePages) * Number(quoteRate)) || 0}
                        </p>
                      </div>
                    ) : (
                      <Input type="number" inputMode="numeric" min={1} placeholder="Price in ₹" value={quoteInput} onChange={(e) => setQuoteInput(e.target.value)} />
                    )}
                    <Button onClick={handleSetPrice} disabled={loading === 'set_price'} className="w-full">
                      {loading === 'set_price' ? 'Saving...' : 'Set price'}
                    </Button>
                  </div>
                )}
                {(currentOrder.platform_fee ?? 0) > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Platform Fee (18%)</span>
                    <span>₹{Number(currentOrder.platform_fee)}</span>
                  </div>
                )}
                {(currentOrder.total_amount ?? 0) > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Total</span>
                    <span className="font-semibold">₹{Number(currentOrder.total_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Created</span>
                  <span>{format(new Date(currentOrder.created_at), 'dd MMM yyyy, hh:mm a')}</span>
                </div>
                {currentOrder.is_urgent && <Badge variant="destructive">Urgent Order</Badge>}
                {currentOrder.description && (
                  <div className="mt-2 p-3 bg-muted rounded-lg">
                    <p className="text-xs text-muted-foreground mb-1">Description</p>
                    <p className="text-sm">{currentOrder.description}</p>
                  </div>
                )}
                {currentOrder.instructions && (
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-xs text-muted-foreground mb-1">Instructions</p>
                    <p className="text-sm">{currentOrder.instructions}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* SECTION 3: Payment */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="w-4 h-4" />
                  Payment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Payment Status</span>
                  <Badge className={statusInfo.badgeClass}>{statusInfo.label}</Badge>
                </div>

                {/* Payment Screenshot */}
                {hasPaymentProof ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Payment Screenshot</p>
                    {paymentProofs.map((proof) => (
                      <div key={proof.id} className="flex items-center justify-between p-2 bg-muted rounded-lg">
                        <div className="flex items-center gap-2 min-w-0">
                          <Image className="w-4 h-4 flex-shrink-0" />
                          <div className="min-w-0">
                            <span className="text-sm truncate block">{proof.file_name}</span>
                            <span className="text-xs text-muted-foreground">{format(new Date(proof.created_at), 'dd MMM, hh:mm a')}</span>
                          </div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => viewProof(proof.file_url)}>
                          <Eye className="w-4 h-4 mr-1" /> View
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-3 text-muted-foreground">
                    <AlertCircle className="w-5 h-5 mx-auto mb-1 opacity-50" />
                    <p className="text-xs">No payment screenshot uploaded</p>
                  </div>
                )}

                {/* Verify / Reject Buttons */}
                {isPaymentVerificationPending && hasPaymentProof && (
                  <div className="flex gap-2">
                    <Button className="flex-1 bg-green-600 hover:bg-green-700" onClick={() => setConfirmAction('verify')} disabled={loading !== null}>
                      <ShieldCheck className="w-4 h-4 mr-1" />
                      Verify Payment
                    </Button>
                    <Button variant="destructive" className="flex-1" onClick={() => setConfirmAction('reject')} disabled={loading !== null}>
                      <XCircle className="w-4 h-4 mr-1" />
                      Reject Payment
                    </Button>
                  </div>
                )}

                {currentOrder.status === 'payment_verified' && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800">
                    <ShieldCheck className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-800 dark:text-green-200">Payment verified — ready for clerk assignment</span>
                  </div>
                )}

                {currentOrder.status === 'payment_failed' && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800">
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span className="text-sm text-red-800 dark:text-red-200">Payment rejected. Waiting for advocate to re-upload.</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* SECTION 4: Clerk Assignment */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <UserCheck className="w-4 h-4" />
                  Clerk
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentOrder.clerk_id ? (
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Assigned Clerk</span>
                      <span className="font-medium">{currentOrder.clerk_name || 'Assigned'}</span>
                    </div>
                    {currentOrder.clerk_phone && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> Mobile</span>
                        <span className="font-mono">{currentOrder.clerk_phone}</span>
                      </div>
                    )}
                  </div>
                ) : canAssignClerk ? (
                  <div className="space-y-2">
                    <Select value={selectedClerkId} onValueChange={setSelectedClerkId}>
                      <SelectTrigger><SelectValue placeholder="Select a verified clerk" /></SelectTrigger>
                      <SelectContent>
                        {(verifiedClerks || []).map(c => (
                          <SelectItem key={c.user_id} value={c.user_id}>{c.full_name || c.phone_number}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button className="w-full" onClick={handleAssignClerk} disabled={loading !== null || !selectedClerkId}>
                      {loading === 'assign' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <UserCheck className="w-4 h-4 mr-1" />}
                      Assign Clerk
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-2">
                    {['payment_pending', 'payment_verification_pending', 'payment_failed'].includes(currentOrder.status)
                      ? 'Payment must be verified before clerk assignment'
                      : 'No clerk assigned'}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* SECTION 5: Work Proof */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Work Proof
                </CardTitle>
              </CardHeader>
              <CardContent>
                {hasClerkProof ? (
                  <div className="space-y-2">
                    {clerkProofs.map((proof) => (
                      <div key={proof.id} className="flex items-center justify-between p-2 bg-muted rounded-lg">
                        <div className="flex items-center gap-2 min-w-0">
                          <Image className="w-4 h-4 flex-shrink-0" />
                          <div className="min-w-0">
                            <span className="text-sm truncate block">{proof.file_name}</span>
                            <span className="text-xs text-muted-foreground">{format(new Date(proof.created_at), 'dd MMM, hh:mm a')}</span>
                          </div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => viewProof(proof.file_url)}>
                          <Eye className="w-4 h-4 mr-1" /> View
                        </Button>
                      </div>
                    ))}
                    {clerkProofs[0]?.notes && (
                      <p className="text-sm text-muted-foreground p-2 bg-muted/50 rounded">Note: {clerkProofs[0].notes}</p>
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

            {/* SECTION 6: Admin Actions */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  Admin Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Status transitions */}
                {currentOrder.status === 'work_completed' && (
                  <div className="flex gap-2">
                    <Button className="flex-1" onClick={() => handleStatusChange('under_review')} disabled={loading !== null}>
                      {loading === 'under_review' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Eye className="w-4 h-4 mr-2" />}
                      Under Review
                    </Button>
                    <Button variant="outline" className="flex-1" onClick={() => handleStatusChange('order_closed')} disabled={loading !== null}>
                      {loading === 'order_closed' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                      Close Order
                    </Button>
                  </div>
                )}
                {currentOrder.status === 'under_review' && (
                  <Button className="w-full" onClick={() => handleStatusChange('order_closed')} disabled={loading !== null}>
                    {loading === 'order_closed' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                    Close Order
                  </Button>
                )}

                {/* Clerk payment received */}
                {['order_closed', 'work_completed', 'under_review', 'payment_received', 'completed'].includes(currentOrder.status) && !currentOrder.clerk_payment_received && (
                  <Button variant="outline" className="w-full" onClick={handleMarkClerkPaid} disabled={loading !== null}>
                    {loading === 'clerk_paid' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wallet className="w-4 h-4 mr-2" />}
                    Mark Clerk Payment Received
                  </Button>
                )}
                {currentOrder.clerk_payment_received && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm text-emerald-800 dark:text-emerald-200">Clerk payment marked as received</span>
                  </div>
                )}

                {/* Admin clerk payment proof upload */}
                {['order_closed', 'work_completed', 'under_review', 'payment_received', 'completed'].includes(currentOrder.status) && (
                  <div className="space-y-2 pt-2 border-t">
                    <p className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Upload className="w-3 h-3" /> Clerk Payment Proof</p>
                    {currentOrder.admin_payment_proof_url ? (
                      <div className="flex items-center justify-between p-2 bg-muted rounded-lg">
                        <div className="flex items-center gap-2"><Image className="w-4 h-4" /><span className="text-sm">Proof uploaded</span></div>
                        <Button size="sm" variant="outline" onClick={() => viewProof(currentOrder.admin_payment_proof_url!)}>
                          <Eye className="w-4 h-4 mr-1" /> View
                        </Button>
                      </div>
                    ) : null}
                    <Button variant="outline" size="sm" className="w-full" onClick={() => adminProofInputRef.current?.click()} disabled={uploadingAdminProof}>
                      {uploadingAdminProof ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                      {currentOrder.admin_payment_proof_url ? 'Replace Proof' : 'Upload Clerk Payment Proof'}
                    </Button>
                    <input type="file" ref={adminProofInputRef} accept="image/*" onChange={handleAdminProofUpload} className="hidden" />
                  </div>
                )}

                {/* If no actions available */}
                {!['work_completed', 'under_review', 'order_closed', 'payment_received', 'completed'].includes(currentOrder.status) && !isPaymentVerificationPending && (
                  <p className="text-sm text-muted-foreground text-center py-2">No admin actions available for current status</p>
                )}
              </CardContent>
            </Card>

            {/* SECTION 7: Final Status Summary */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Final Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Current Status</span>
                  <Badge className={statusInfo.badgeClass}>{statusInfo.label}</Badge>
                </div>
                {currentOrder.status === 'order_closed' && currentOrder.completed_at && (
                  <p className="text-xs text-muted-foreground mt-2">Closed on {format(new Date(currentOrder.completed_at as string), 'dd MMM yyyy, hh:mm a')}</p>
                )}
                {currentOrder.status === 'order_cancelled' && (
                  <p className="text-xs text-red-600 mt-2">This order has been cancelled.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </DialogContent>
      </Dialog>

      {/* Proof Viewer */}
      <Dialog open={proofViewerOpen} onOpenChange={setProofViewerOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>View Proof</DialogTitle></DialogHeader>
          {viewingProofUrl && (
            viewingProofUrl.endsWith('.pdf')
              ? <iframe src={viewingProofUrl} className="w-full h-[70vh]" title="Proof document" />
              : <img src={viewingProofUrl} alt="Proof" className="w-full max-h-[70vh] object-contain" />
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Verify/Reject */}
      <AlertDialog open={confirmAction !== null} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
        <AlertDialogContent className="max-w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {confirmAction === 'verify' ? (
                <><ShieldCheck className="w-5 h-5 text-green-600" /> Verify Payment</>
              ) : (
                <><XCircle className="w-5 h-5 text-destructive" /> Reject Payment</>
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'verify'
                ? 'Are you sure you want to verify this payment? The order will move to clerk assignment.'
                : 'Are you sure you want to reject this payment? The advocate will need to re-upload a valid screenshot.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)} disabled={loading !== null} className="flex-1">
              Cancel
            </Button>
            <Button
              variant={confirmAction === 'reject' ? 'destructive' : 'default'}
              className={`flex-1 ${confirmAction === 'verify' ? 'bg-green-600 hover:bg-green-700' : ''}`}
              onClick={confirmAction === 'verify' ? handleVerifyPayment : handleRejectPayment}
              disabled={loading !== null}
            >
              {loading !== null ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Confirm
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
