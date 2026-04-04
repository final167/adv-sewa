import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import BottomNav from '@/components/layout/BottomNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, FileText, Upload, CheckCircle2, Clock, AlertCircle, IndianRupee, ShieldAlert, ShieldCheck, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { NativeHeader } from '@/components/layout/NativeHeader';

const PLATFORM_FEE_RATE = 0.18; // 18% platform fee

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  instructions: string | null;
  is_urgent: boolean;
  status: string;
  price: number;
  created_at: string;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
}

export default function ClerkTasks() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedTask, setSelectedTask] = useState<Order | null>(null);
  const [proofNotes, setProofNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [commissionRate, setCommissionRate] = useState(PLATFORM_FEE_RATE);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);

  // Fetch clerk profile to check verification status
  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['clerk-profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('verification_status')
        .eq('user_id', user?.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const isVerified = profile?.verification_status === 'verified';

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

  // Calculate clerk earnings (work amount - platform fee)
  const calculateClerkEarnings = (workAmount: number) => {
    const platformFee = workAmount * commissionRate;
    const clerkReceivable = workAmount - platformFee;
    return { platformFee, clerkReceivable };
  };

  const { data: tasks, isLoading } = useQuery({
    queryKey: ['clerk-tasks', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`id, order_number, description, instructions, is_urgent, status, price, created_at, clerk_payment_received, admin_payment_proof_url, court:courts(name), work_type:work_types(name)`)
        .eq('clerk_id', user?.id)
        .order('is_urgent', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Order[];
    },
    enabled: !!user?.id,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: string }) => {
      const updates: Record<string, unknown> = { status };
      if (status === 'in_process') {
        updates.assigned_at = new Date().toISOString();
      }
      if (status === 'proof_uploaded') {
        updates.completed_at = new Date().toISOString();
      }
      
      const { error } = await supabase
        .from('orders')
        .update(updates)
        .eq('id', orderId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clerk-tasks'] });
      toast.success('Status updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newFiles = Array.from(files);
    const total = selectedFiles.length + newFiles.length;
    if (total > 10) {
      toast.error('Maximum 10 files allowed');
      return;
    }
    const previews = newFiles.map(f => URL.createObjectURL(f));
    setSelectedFiles(prev => [...prev, ...newFiles]);
    setFilePreviews(prev => [...prev, ...previews]);
  };

  const removeSelectedFile = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    setFilePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const handleProofSubmit = async () => {
    if (!user || !selectedTask || selectedFiles.length === 0) return;

    setUploading(true);
    try {
      for (const file of selectedFiles) {
        const fileExt = file.name.split('.').pop();
        const filePath = `${selectedTask.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('proofs')
          .upload(filePath, file);
        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('proofs')
          .getPublicUrl(filePath);

        const { error: proofError } = await supabase
          .from('order_proofs')
          .insert({
            order_id: selectedTask.id,
            file_url: publicUrl,
            file_name: file.name,
            file_type: file.type,
            notes: proofNotes,
            uploaded_by: user.id,
          });
        if (proofError) throw proofError;
      }

      await updateStatus.mutateAsync({ orderId: selectedTask.id, status: 'work_completed' });
      
      setSelectedTask(null);
      setProofNotes('');
      filePreviews.forEach(url => URL.revokeObjectURL(url));
      setSelectedFiles([]);
      setFilePreviews([]);
      toast.success('Proof uploaded successfully!');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Upload failed';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const getStatusBadge = (status: string, clerkPaymentReceived?: boolean) => {
    switch (status) {
      case 'clerk_assigned':
      case 'assigned':
        return <Badge className="bg-blue-100 text-blue-800"><Clock className="w-3 h-3 mr-1" />Assigned</Badge>;
      case 'work_in_progress':
      case 'in_process':
        return <Badge className="bg-purple-100 text-purple-800"><FileText className="w-3 h-3 mr-1" />In Process</Badge>;
      case 'work_completed':
      case 'proof_uploaded':
        return <Badge className="bg-cyan-100 text-cyan-800"><CheckCircle2 className="w-3 h-3 mr-1" />Work Completed</Badge>;
      case 'under_review':
        return <Badge className="bg-indigo-100 text-indigo-800"><Clock className="w-3 h-3 mr-1" />Under Review</Badge>;
      case 'order_closed':
        if (clerkPaymentReceived) {
          return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="w-3 h-3 mr-1" />Payment Received</Badge>;
        }
        return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="w-3 h-3 mr-1" />Completed</Badge>;
      case 'payment_initiated':
        return <Badge className="bg-orange-100 text-orange-800"><Clock className="w-3 h-3 mr-1" />Payment Pending</Badge>;
      case 'payment_received':
        if (clerkPaymentReceived) {
          return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="w-3 h-3 mr-1" />Payment Received</Badge>;
        }
        return <Badge className="bg-amber-100 text-amber-800"><Clock className="w-3 h-3 mr-1" />Awaiting Payment</Badge>;
      default:
        return <Badge variant="secondary">{status.replace(/_/g, ' ')}</Badge>;
    }
  };

  const activeTasks = tasks?.filter(t => ['assigned', 'in_process', 'clerk_assigned', 'work_in_progress'].includes(t.status)) || [];
  const completedTasks = tasks?.filter(t => !['assigned', 'in_process', 'clerk_assigned', 'work_in_progress'].includes(t.status)) || [];

  const navigate = useNavigate();

  return (
    <BottomNav>
      <NativeHeader title="My Tasks" subtitle="Tasks assigned to you" />
      <div className="px-4 py-4 max-w-[420px] mx-auto space-y-4">

        {/* Verification Warning Banner */}
        {!profileLoading && !isVerified && (
          <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="font-medium text-amber-800 dark:text-amber-200">
                    Verification Required
                  </p>
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    {profile?.verification_status === 'rejected' 
                      ? 'Your verification was rejected. Please upload a valid ID document.'
                      : 'Please upload your Clerk ID / Court Pass to get verified and start working on tasks.'}
                  </p>
                  <Button 
                    size="sm" 
                    variant="outline"
                    className="border-amber-500 text-amber-700 hover:bg-amber-100"
                    onClick={() => navigate('/clerk/profile')}
                  >
                    Go to Profile
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Verified Badge */}
        {!profileLoading && isVerified && (
          <div className="flex items-center gap-2 text-sm text-green-600">
            <ShieldCheck className="w-4 h-4" />
            <span>Verified Clerk</span>
          </div>
        )}

        {isLoading || profileLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : tasks?.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No tasks assigned yet</p>
              <p className="text-sm text-muted-foreground">
                {isVerified 
                  ? 'Wait for admin to assign tasks' 
                  : 'Get verified first to receive task assignments'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Active Tasks */}
            {activeTasks.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-primary" />
                  Active Tasks ({activeTasks.length})
                </h3>
                {activeTasks.map((task) => (
                  <Card key={task.id} className={task.is_urgent ? 'border-destructive' : ''}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <p className="font-mono text-sm text-muted-foreground">{task.order_number}</p>
                          <p className="font-medium">{task.work_type?.name}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {getStatusBadge(task.status, task.clerk_payment_received)}
                          {task.is_urgent && <Badge variant="destructive">Urgent</Badge>}
                        </div>
                      </div>

                      <div className="space-y-1 text-sm mb-4">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Court</span>
                          <span>{task.court?.name}</span>
                        </div>
                        {task.description && (
                          <p className="text-muted-foreground text-xs bg-muted p-2 rounded mt-2">
                            {task.description}
                          </p>
                        )}
                        {task.instructions && (
                          <p className="text-xs text-primary bg-primary/5 p-2 rounded">
                            📝 {task.instructions}
                          </p>
                        )}
                        
                        {/* Clerk Payment Breakdown - shows platform fee deduction */}
                        <div className="mt-3 p-3 bg-muted/50 rounded-lg border space-y-2">
                          <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <IndianRupee className="w-3 h-3" />
                            Payment Breakdown
                          </div>
                          <div className="flex justify-between text-xs">
                            <span>Work Amount</span>
                            <span>₹{task.price.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-xs text-destructive">
                            <span>Platform Fee ({(commissionRate * 100).toFixed(0)}%)</span>
                            <span>-₹{calculateClerkEarnings(task.price).platformFee.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-sm font-medium pt-1 border-t">
                            <span>Your Earnings</span>
                            <span className="text-green-600">₹{calculateClerkEarnings(task.price).clerkReceivable.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        {(task.status === 'assigned' || task.status === 'clerk_assigned') && (
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => updateStatus.mutate({ orderId: task.id, status: 'work_in_progress' })}
                            className="flex-1"
                            disabled={!isVerified}
                            title={!isVerified ? 'Verification required' : undefined}
                          >
                            Start Work
                          </Button>
                        )}
                        {(task.status === 'in_process' || task.status === 'work_in_progress') && (
                          <Button 
                            size="sm"
                            onClick={() => setSelectedTask(task)}
                            className="flex-1"
                            disabled={!isVerified}
                            title={!isVerified ? 'Verification required' : undefined}
                          >
                            <Upload className="w-4 h-4 mr-2" />
                            Upload Proof
                          </Button>
                        )}
                      </div>
                      {!isVerified && task.status !== 'proof_uploaded' && (
                        <p className="text-xs text-amber-600 mt-2">
                          ⚠️ Complete verification to perform actions
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* Completed Tasks */}
            {completedTasks.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-medium text-muted-foreground">
                  Completed ({completedTasks.length})
                </h3>
                {completedTasks.map((task) => {
                  const { platformFee, clerkReceivable } = calculateClerkEarnings(task.price);
                  return (
                    <Card key={task.id} className={task.clerk_payment_received ? 'border-green-200' : ''}>
                      <CardContent className="p-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-sm">{task.work_type?.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {format(new Date(task.created_at), 'dd MMM yyyy')}
                            </p>
                          </div>
                          {getStatusBadge(task.status, task.clerk_payment_received)}
                        </div>
                        
                        {/* Payment Breakdown for Completed Tasks */}
                        <div className="mt-2 pt-2 border-t space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Work Amount</span>
                            <span>₹{task.price.toFixed(0)}</span>
                          </div>
                          <div className="flex justify-between text-xs text-destructive">
                            <span>Platform Fee ({(commissionRate * 100).toFixed(0)}%)</span>
                            <span>-₹{platformFee.toFixed(0)}</span>
                          </div>
                          <div className="flex justify-between text-sm font-medium">
                            <span>Your Earnings</span>
                            <span className={task.clerk_payment_received ? 'text-green-600' : ''}>
                              ₹{clerkReceivable.toFixed(0)}
                            </span>
                          </div>
                        </div>

                        {/* Payment Status Message */}
                        {['proof_uploaded', 'payment_initiated', 'payment_received'].includes(task.status) && !task.clerk_payment_received && (
                          <div className="flex items-center gap-2 mt-2 p-2 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-800">
                            <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                            <span className="text-xs text-amber-700 dark:text-amber-300">
                              Payment Pending from Admin
                            </span>
                          </div>
                        )}
                        {task.clerk_payment_received && (
                          <div className="flex items-center gap-2 mt-2 p-2 bg-green-50 dark:bg-green-950/30 rounded border border-green-200 dark:border-green-800">
                            <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                            <span className="text-xs text-green-700 dark:text-green-300">
                              Payment Received from Admin
                            </span>
                          </div>
                        )}
                        {task.admin_payment_proof_url && (
                          <div className="mt-2">
                            <a 
                              href={task.admin_payment_proof_url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-xs text-primary hover:underline flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              View Admin Payment Proof
                            </a>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Proof Upload Dialog */}
        <Dialog open={!!selectedTask} onOpenChange={(open) => {
          if (!open) {
            setSelectedTask(null);
            setProofNotes('');
            filePreviews.forEach(url => URL.revokeObjectURL(url));
            setSelectedFiles([]);
            setFilePreviews([]);
          }
        }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Upload Work Proof</DialogTitle>
              <DialogDescription>
                Upload proof of completed work for {selectedTask?.work_type?.name} (Max 10 files)
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Notes (Optional)</Label>
                <Textarea
                  placeholder="Add any notes about the completed work"
                  value={proofNotes}
                  onChange={(e) => setProofNotes(e.target.value)}
                />
              </div>

              {/* File Previews */}
              {filePreviews.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {filePreviews.map((preview, index) => (
                    <div key={index} className="relative group">
                      {selectedFiles[index]?.type?.startsWith('image/') ? (
                        <img 
                          src={preview} 
                          alt={`Preview ${index + 1}`}
                          className="w-full h-20 object-cover rounded-lg border"
                        />
                      ) : (
                        <div className="w-full h-20 flex items-center justify-center rounded-lg border bg-muted">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <button
                        onClick={() => removeSelectedFile(index)}
                        className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center text-xs"
                      >
                        ×
                      </button>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {selectedFiles[index]?.name}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {selectedFiles.length < 10 && (
                <div>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    multiple
                    onChange={handleFileSelect}
                    disabled={uploading}
                    className="block w-full text-sm text-muted-foreground
                      file:mr-4 file:py-2 file:px-4
                      file:rounded-md file:border-0
                      file:text-sm file:font-medium
                      file:bg-primary file:text-primary-foreground
                      hover:file:bg-primary/90
                      file:cursor-pointer"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {selectedFiles.length}/10 files selected
                  </p>
                </div>
              )}

              <Button
                className="w-full"
                onClick={handleProofSubmit}
                disabled={uploading || selectedFiles.length === 0}
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Submit Proof ({selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''})
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </BottomNav>
  );
}
