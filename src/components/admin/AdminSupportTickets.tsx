 import { useState } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { supabase } from '@/integrations/supabase/client';
 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { Button } from '@/components/ui/button';
 import { Input } from '@/components/ui/input';
 import { Textarea } from '@/components/ui/textarea';
 import { Badge } from '@/components/ui/badge';
 import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
 import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
 import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
 import { toast } from 'sonner';
 import { MessageSquare, Send, Loader2, Clock, CheckCircle2, Settings, Plus, Trash2 } from 'lucide-react';
 import { format } from 'date-fns';
 
 interface TicketCategory {
   id: string;
   name: string;
   is_active: boolean;
 }
 
 interface TicketReply {
   id: string;
   message: string;
   is_admin_reply: boolean;
   created_at: string;
 }
 
 interface Profile {
   full_name: string | null;
   phone_number: string;
 }
 
 interface Ticket {
   id: string;
   user_id: string;
   subject: string;
   message: string;
   status: string;
   created_at: string;
   category: TicketCategory | null;
 }
 
 export function AdminSupportTickets() {
   const queryClient = useQueryClient();
   const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
   const [newReply, setNewReply] = useState('');
   const [newCategory, setNewCategory] = useState('');
   const [userProfile, setUserProfile] = useState<Profile | null>(null);
 
   const { data: tickets, isLoading } = useQuery({
     queryKey: ['admin-tickets'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('support_tickets')
         .select('*, category:ticket_categories(id, name, is_active)')
         .order('created_at', { ascending: false });
       if (error) throw error;
       return data as Ticket[];
     },
   });
 
   const { data: categories } = useQuery({
     queryKey: ['all-ticket-categories'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('ticket_categories')
         .select('*')
         .order('name');
       if (error) throw error;
       return data as TicketCategory[];
     },
   });
 
   const { data: replies } = useQuery({
     queryKey: ['admin-ticket-replies', selectedTicket?.id],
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
 
   // Fetch user profile when ticket is selected
   const fetchUserProfile = async (userId: string) => {
     const { data } = await supabase
       .from('profiles')
       .select('full_name, phone_number')
       .eq('user_id', userId)
       .maybeSingle();
     setUserProfile(data);
   };
 
   const updateTicketStatus = useMutation({
     mutationFn: async ({ ticketId, status }: { ticketId: string; status: string }) => {
       const { error } = await supabase
         .from('support_tickets')
         .update({ status })
         .eq('id', ticketId);
       if (error) throw error;
 
       // Create notification for user
       const ticket = tickets?.find(t => t.id === ticketId);
       if (ticket) {
         await supabase.from('notifications').insert({
           user_id: ticket.user_id,
           type: 'ticket_status',
           title: 'Ticket Status Updated',
           message: `Your ticket "${ticket.subject}" is now ${status}`,
           data: { ticket_id: ticketId },
         });
       }
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
       toast.success('Status updated');
     },
   });
 
   const addReply = useMutation({
     mutationFn: async () => {
       if (!selectedTicket) return;
       
       // Get admin user id
       const { data: { user } } = await supabase.auth.getUser();
       if (!user) throw new Error('Not authenticated');
 
       const { error } = await supabase
         .from('ticket_replies')
         .insert({
           ticket_id: selectedTicket.id,
           user_id: user.id,
           message: newReply,
           is_admin_reply: true,
         });
       if (error) throw error;
 
       // Create notification for user
       await supabase.from('notifications').insert({
         user_id: selectedTicket.user_id,
         type: 'ticket_reply',
         title: 'New Reply on Your Ticket',
         message: `Admin replied to "${selectedTicket.subject}"`,
         data: { ticket_id: selectedTicket.id },
       });
 
       // Update status to in_progress if open
       if (selectedTicket.status === 'open') {
         await supabase
           .from('support_tickets')
           .update({ status: 'in_progress' })
           .eq('id', selectedTicket.id);
       }
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['admin-ticket-replies', selectedTicket?.id] });
       queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
       setNewReply('');
       toast.success('Reply sent');
     },
   });
 
   const addCategory = useMutation({
     mutationFn: async () => {
       const { error } = await supabase
         .from('ticket_categories')
         .insert({ name: newCategory });
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['all-ticket-categories'] });
       setNewCategory('');
       toast.success('Category added');
     },
   });
 
   const toggleCategory = useMutation({
     mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
       const { error } = await supabase
         .from('ticket_categories')
         .update({ is_active })
         .eq('id', id);
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['all-ticket-categories'] });
     },
   });
 
   const deleteCategory = useMutation({
     mutationFn: async (id: string) => {
       const { error } = await supabase
         .from('ticket_categories')
         .delete()
         .eq('id', id);
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['all-ticket-categories'] });
       toast.success('Category deleted');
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
 
   const openTickets = tickets?.filter(t => t.status === 'open') || [];
   const inProgressTickets = tickets?.filter(t => t.status === 'in_progress') || [];
   const closedTickets = tickets?.filter(t => ['resolved', 'closed'].includes(t.status)) || [];
 
   return (
     <div className="space-y-4">
       <Tabs defaultValue="tickets">
         <TabsList className="grid w-full grid-cols-2">
           <TabsTrigger value="tickets">
             <MessageSquare className="w-4 h-4 mr-1" />
             Tickets ({tickets?.length || 0})
           </TabsTrigger>
           <TabsTrigger value="categories">
             <Settings className="w-4 h-4 mr-1" />
             Categories
           </TabsTrigger>
         </TabsList>
 
         <TabsContent value="tickets" className="space-y-4 mt-4">
           {isLoading ? (
             <div className="flex justify-center py-8">
               <Loader2 className="w-6 h-6 animate-spin" />
             </div>
           ) : (
             <Tabs defaultValue="open">
               <TabsList className="grid w-full grid-cols-3">
                 <TabsTrigger value="open">Open ({openTickets.length})</TabsTrigger>
                 <TabsTrigger value="progress">In Progress ({inProgressTickets.length})</TabsTrigger>
                 <TabsTrigger value="closed">Closed ({closedTickets.length})</TabsTrigger>
               </TabsList>
 
               <TabsContent value="open" className="space-y-2 mt-2">
                 {openTickets.length === 0 ? (
                   <p className="text-center text-muted-foreground py-8">No open tickets</p>
                 ) : (
                   openTickets.map((ticket) => (
                     <Card key={ticket.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setSelectedTicket(ticket); fetchUserProfile(ticket.user_id); }}>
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
                   ))
                 )}
               </TabsContent>
 
               <TabsContent value="progress" className="space-y-2 mt-2">
                 {inProgressTickets.length === 0 ? (
                   <p className="text-center text-muted-foreground py-8">No tickets in progress</p>
                 ) : (
                   inProgressTickets.map((ticket) => (
                     <Card key={ticket.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setSelectedTicket(ticket); fetchUserProfile(ticket.user_id); }}>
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
                   ))
                 )}
               </TabsContent>
 
               <TabsContent value="closed" className="space-y-2 mt-2">
                 {closedTickets.length === 0 ? (
                   <p className="text-center text-muted-foreground py-8">No closed tickets</p>
                 ) : (
                   closedTickets.map((ticket) => (
                     <Card key={ticket.id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setSelectedTicket(ticket); fetchUserProfile(ticket.user_id); }}>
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
                   ))
                 )}
               </TabsContent>
             </Tabs>
           )}
         </TabsContent>
 
         <TabsContent value="categories" className="space-y-4 mt-4">
           <Card>
             <CardHeader>
               <CardTitle className="text-base">Manage Categories</CardTitle>
             </CardHeader>
             <CardContent className="space-y-4">
               <div className="flex gap-2">
                 <Input
                   value={newCategory}
                   onChange={(e) => setNewCategory(e.target.value)}
                   placeholder="New category name"
                 />
                 <Button onClick={() => addCategory.mutate()} disabled={!newCategory}>
                   <Plus className="w-4 h-4" />
                 </Button>
               </div>
 
               <div className="space-y-2">
                 {categories?.map((cat) => (
                   <div key={cat.id} className="flex items-center justify-between p-2 bg-muted rounded">
                     <span className={cat.is_active ? '' : 'text-muted-foreground line-through'}>{cat.name}</span>
                     <div className="flex gap-2">
                       <Button
                         size="sm"
                         variant={cat.is_active ? 'outline' : 'default'}
                         onClick={() => toggleCategory.mutate({ id: cat.id, is_active: !cat.is_active })}
                       >
                         {cat.is_active ? 'Disable' : 'Enable'}
                       </Button>
                       <Button
                         size="sm"
                         variant="destructive"
                         onClick={() => deleteCategory.mutate(cat.id)}
                       >
                         <Trash2 className="w-4 h-4" />
                       </Button>
                     </div>
                   </div>
                 ))}
               </div>
             </CardContent>
           </Card>
         </TabsContent>
       </Tabs>
 
       {/* Ticket Detail Dialog */}
       <Dialog open={!!selectedTicket} onOpenChange={() => { setSelectedTicket(null); setUserProfile(null); }}>
         <DialogContent className="max-h-[85vh] overflow-hidden flex flex-col">
           <DialogHeader>
             <DialogTitle className="pr-8 truncate">{selectedTicket?.subject}</DialogTitle>
             <div className="flex items-center gap-2 flex-wrap">
               {selectedTicket && getStatusBadge(selectedTicket.status)}
               <span className="text-xs text-muted-foreground">{selectedTicket?.category?.name}</span>
               {userProfile && (
                 <span className="text-xs text-primary">{userProfile.full_name || userProfile.phone_number}</span>
               )}
             </div>
           </DialogHeader>
 
           {/* Status Actions */}
           <div className="flex gap-2 flex-wrap">
             <Select 
               value={selectedTicket?.status} 
               onValueChange={(status) => selectedTicket && updateTicketStatus.mutate({ ticketId: selectedTicket.id, status })}
             >
               <SelectTrigger className="w-40">
                 <SelectValue />
               </SelectTrigger>
               <SelectContent>
                 <SelectItem value="open">Open</SelectItem>
                 <SelectItem value="in_progress">In Progress</SelectItem>
                 <SelectItem value="resolved">Resolved</SelectItem>
                 <SelectItem value="closed">Closed</SelectItem>
               </SelectContent>
             </Select>
           </div>
           
           <div className="flex-1 overflow-y-auto space-y-3 py-4">
             {/* Original message */}
             <div className="p-3 bg-muted rounded-lg">
               <p className="text-xs text-muted-foreground mb-1">User's message</p>
               <p className="text-sm">{selectedTicket?.message}</p>
             </div>
             
             {/* Replies */}
             {replies?.map((reply) => (
               <div 
                 key={reply.id} 
                 className={`p-3 rounded-lg ${reply.is_admin_reply ? 'bg-primary/10 ml-4' : 'bg-muted mr-4'}`}
               >
                 <p className="text-xs text-muted-foreground mb-1">
                   {reply.is_admin_reply ? 'Admin' : 'User'} • {format(new Date(reply.created_at), 'dd MMM, hh:mm a')}
                 </p>
                 <p className="text-sm">{reply.message}</p>
               </div>
             ))}
           </div>
 
           <div className="flex gap-2 pt-4 border-t">
             <Textarea
               value={newReply}
               onChange={(e) => setNewReply(e.target.value)}
               placeholder="Type your reply..."
               rows={2}
               className="resize-none"
             />
             <Button onClick={() => addReply.mutate()} disabled={!newReply}>
               <Send className="w-4 h-4" />
             </Button>
           </div>
         </DialogContent>
       </Dialog>
     </div>
   );
 }