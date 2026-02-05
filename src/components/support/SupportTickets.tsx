 import { useState } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { supabase } from '@/integrations/supabase/client';
 import { useAuth } from '@/hooks/useAuth';
 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { Button } from '@/components/ui/button';
 import { Input } from '@/components/ui/input';
 import { Label } from '@/components/ui/label';
 import { Textarea } from '@/components/ui/textarea';
 import { Badge } from '@/components/ui/badge';
 import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
 import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
 import { toast } from 'sonner';
 import { MessageSquare, Plus, Loader2, Send, Clock, CheckCircle2 } from 'lucide-react';
 import { format } from 'date-fns';
 
 interface TicketCategory {
   id: string;
   name: string;
 }
 
 interface TicketReply {
   id: string;
   message: string;
   is_admin_reply: boolean;
   created_at: string;
 }
 
 interface Ticket {
   id: string;
   subject: string;
   message: string;
   status: string;
   created_at: string;
   category: TicketCategory | null;
 }
 
 export function SupportTickets() {
   const { user } = useAuth();
   const queryClient = useQueryClient();
   const [createDialogOpen, setCreateDialogOpen] = useState(false);
   const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
   const [newReply, setNewReply] = useState('');
   const [formData, setFormData] = useState({ subject: '', message: '', category_id: '' });
 
   const { data: categories } = useQuery({
     queryKey: ['ticket-categories'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('ticket_categories')
         .select('id, name')
         .eq('is_active', true);
       if (error) throw error;
       return data as TicketCategory[];
     },
   });
 
   const { data: tickets, isLoading } = useQuery({
     queryKey: ['user-tickets', user?.id],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('support_tickets')
         .select('*, category:ticket_categories(id, name)')
         .eq('user_id', user?.id)
         .order('created_at', { ascending: false });
       if (error) throw error;
       return data as Ticket[];
     },
     enabled: !!user?.id,
   });
 
   const { data: replies } = useQuery({
     queryKey: ['ticket-replies', selectedTicket?.id],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('ticket_replies')
         .select('*')
         .eq('ticket_id', selectedTicket?.id)
         .order('created_at', { ascending: true });
       if (error) throw error;
       return data as TicketReply[];
     },
     enabled: !!selectedTicket?.id,
   });
 
   const createTicket = useMutation({
     mutationFn: async () => {
       if (!user) return;
       const { error } = await supabase
         .from('support_tickets')
         .insert({
           user_id: user.id,
           subject: formData.subject,
           message: formData.message,
           category_id: formData.category_id || null,
         });
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['user-tickets'] });
       setCreateDialogOpen(false);
       setFormData({ subject: '', message: '', category_id: '' });
       toast.success('Ticket created successfully');
     },
     onError: (error: Error) => {
       toast.error(error.message);
     },
   });
 
   const addReply = useMutation({
     mutationFn: async () => {
       if (!user || !selectedTicket) return;
       const { error } = await supabase
         .from('ticket_replies')
         .insert({
           ticket_id: selectedTicket.id,
           user_id: user.id,
           message: newReply,
           is_admin_reply: false,
         });
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['ticket-replies', selectedTicket?.id] });
       setNewReply('');
       toast.success('Reply sent');
     },
     onError: (error: Error) => {
       toast.error(error.message);
     },
   });
 
   const getStatusBadge = (status: string) => {
     switch (status) {
       case 'open':
         return <Badge variant="secondary"><Clock className="w-3 h-3 mr-1" />Open</Badge>;
       case 'in_progress':
         return <Badge className="bg-blue-100 text-blue-800">In Progress</Badge>;
       case 'resolved':
         return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="w-3 h-3 mr-1" />Resolved</Badge>;
       case 'closed':
         return <Badge variant="outline">Closed</Badge>;
       default:
         return <Badge variant="secondary">{status}</Badge>;
     }
   };
 
   return (
     <div className="space-y-4">
       <div className="flex items-center justify-between">
         <h2 className="text-lg font-semibold flex items-center gap-2">
           <MessageSquare className="w-5 h-5" />
           Support Tickets
         </h2>
         <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
           <Plus className="w-4 h-4 mr-1" />
           New Ticket
         </Button>
       </div>
 
       {isLoading ? (
         <div className="flex justify-center py-8">
           <Loader2 className="w-6 h-6 animate-spin" />
         </div>
       ) : tickets?.length === 0 ? (
         <Card>
           <CardContent className="py-8 text-center text-muted-foreground">
             <MessageSquare className="w-10 h-10 mx-auto mb-2 opacity-50" />
             <p>No support tickets yet</p>
           </CardContent>
         </Card>
       ) : (
         <div className="space-y-2">
           {tickets?.map((ticket) => (
             <Card key={ticket.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedTicket(ticket)}>
               <CardContent className="p-3">
                 <div className="flex items-start justify-between gap-2">
                   <div className="min-w-0">
                     <p className="font-medium truncate">{ticket.subject}</p>
                     <p className="text-xs text-muted-foreground">
                       {ticket.category?.name} • {format(new Date(ticket.created_at), 'dd MMM yyyy')}
                     </p>
                   </div>
                   {getStatusBadge(ticket.status)}
                 </div>
               </CardContent>
             </Card>
           ))}
         </div>
       )}
 
       {/* Create Ticket Dialog */}
       <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
         <DialogContent>
           <DialogHeader>
             <DialogTitle>Create Support Ticket</DialogTitle>
           </DialogHeader>
           <div className="space-y-4">
             <div className="space-y-2">
               <Label>Category</Label>
               <Select value={formData.category_id} onValueChange={(v) => setFormData(prev => ({ ...prev, category_id: v }))}>
                 <SelectTrigger>
                   <SelectValue placeholder="Select category" />
                 </SelectTrigger>
                 <SelectContent>
                   {categories?.map((cat) => (
                     <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                   ))}
                 </SelectContent>
               </Select>
             </div>
             <div className="space-y-2">
               <Label>Subject</Label>
               <Input
                 value={formData.subject}
                 onChange={(e) => setFormData(prev => ({ ...prev, subject: e.target.value }))}
                 placeholder="Brief description of your issue"
               />
             </div>
             <div className="space-y-2">
               <Label>Message</Label>
               <Textarea
                 value={formData.message}
                 onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                 placeholder="Describe your issue in detail"
                 rows={4}
               />
             </div>
           </div>
           <DialogFooter>
             <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
             <Button onClick={() => createTicket.mutate()} disabled={!formData.subject || !formData.message}>
               Create Ticket
             </Button>
           </DialogFooter>
         </DialogContent>
       </Dialog>
 
       {/* Ticket Detail Dialog */}
       <Dialog open={!!selectedTicket} onOpenChange={() => setSelectedTicket(null)}>
         <DialogContent className="max-h-[80vh] overflow-hidden flex flex-col">
           <DialogHeader>
             <DialogTitle className="pr-8 truncate">{selectedTicket?.subject}</DialogTitle>
             <div className="flex items-center gap-2">
               {selectedTicket && getStatusBadge(selectedTicket.status)}
               <span className="text-xs text-muted-foreground">
                 {selectedTicket?.category?.name}
               </span>
             </div>
           </DialogHeader>
           
           <div className="flex-1 overflow-y-auto space-y-3 py-4">
             {/* Original message */}
             <div className="p-3 bg-muted rounded-lg">
               <p className="text-xs text-muted-foreground mb-1">Your message</p>
               <p className="text-sm">{selectedTicket?.message}</p>
             </div>
             
             {/* Replies */}
             {replies?.map((reply) => (
               <div 
                 key={reply.id} 
                 className={`p-3 rounded-lg ${reply.is_admin_reply ? 'bg-primary/10 ml-4' : 'bg-muted mr-4'}`}
               >
                 <p className="text-xs text-muted-foreground mb-1">
                   {reply.is_admin_reply ? 'Admin' : 'You'} • {format(new Date(reply.created_at), 'dd MMM, hh:mm a')}
                 </p>
                 <p className="text-sm">{reply.message}</p>
               </div>
             ))}
           </div>
 
           {selectedTicket?.status !== 'closed' && (
             <div className="flex gap-2 pt-4 border-t">
               <Input
                 value={newReply}
                 onChange={(e) => setNewReply(e.target.value)}
                 placeholder="Type your reply..."
                 onKeyDown={(e) => e.key === 'Enter' && newReply && addReply.mutate()}
               />
               <Button onClick={() => addReply.mutate()} disabled={!newReply}>
                 <Send className="w-4 h-4" />
               </Button>
             </div>
           )}
         </DialogContent>
       </Dialog>
     </div>
   );
 }