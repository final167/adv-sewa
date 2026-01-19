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
import { Loader2, FileText, Upload, CheckCircle2, Clock, AlertCircle, IndianRupee } from 'lucide-react';
import { format } from 'date-fns';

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
        .select(`
          *,
          court:courts(name),
          work_type:work_types(name)
        `)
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

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !selectedTask) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${selectedTask.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('proofs')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('proofs')
        .getPublicUrl(filePath);

      // Insert proof record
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

      // Update order status
      await updateStatus.mutateAsync({ orderId: selectedTask.id, status: 'proof_uploaded' });
      
      setSelectedTask(null);
      setProofNotes('');
      toast.success('Proof uploaded successfully!');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Upload failed';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'assigned':
        return <Badge className="bg-blue-100 text-blue-800"><Clock className="w-3 h-3 mr-1" />Assigned</Badge>;
      case 'in_process':
        return <Badge className="bg-purple-100 text-purple-800"><FileText className="w-3 h-3 mr-1" />In Process</Badge>;
      case 'proof_uploaded':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="w-3 h-3 mr-1" />Proof Uploaded</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const activeTasks = tasks?.filter(t => ['assigned', 'in_process'].includes(t.status)) || [];
  const completedTasks = tasks?.filter(t => !['assigned', 'in_process'].includes(t.status)) || [];

  return (
    <BottomNav>
      <div className="p-4 max-w-md mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold">My Tasks</h1>
          <p className="text-muted-foreground text-sm">Tasks assigned to you</p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : tasks?.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No tasks assigned yet</p>
              <p className="text-sm text-muted-foreground">Wait for admin to assign tasks</p>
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
                          {getStatusBadge(task.status)}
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
                        {task.status === 'assigned' && (
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => updateStatus.mutate({ orderId: task.id, status: 'in_process' })}
                            className="flex-1"
                          >
                            Start Work
                          </Button>
                        )}
                        {task.status === 'in_process' && (
                          <Button 
                            size="sm"
                            onClick={() => setSelectedTask(task)}
                            className="flex-1"
                          >
                            <Upload className="w-4 h-4 mr-2" />
                            Upload Proof
                          </Button>
                        )}
                      </div>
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
                {completedTasks.map((task) => (
                  <Card key={task.id} className="opacity-75">
                    <CardContent className="p-3">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-medium text-sm">{task.work_type?.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {format(new Date(task.created_at), 'dd MMM yyyy')}
                          </p>
                        </div>
                        {getStatusBadge(task.status)}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}

        {/* Proof Upload Dialog */}
        <Dialog open={!!selectedTask} onOpenChange={() => setSelectedTask(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload Proof</DialogTitle>
              <DialogDescription>
                Upload proof of completed work for {selectedTask?.work_type?.name}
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
              <div>
                <Label>Upload File</Label>
                <div className="mt-2">
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleProofUpload}
                    disabled={uploading}
                    className="block w-full text-sm text-muted-foreground
                      file:mr-4 file:py-2 file:px-4
                      file:rounded-md file:border-0
                      file:text-sm file:font-medium
                      file:bg-primary file:text-primary-foreground
                      hover:file:bg-primary/90
                      file:cursor-pointer"
                  />
                </div>
                {uploading && (
                  <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Uploading...
                  </div>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </BottomNav>
  );
}
