 import { useEffect, useState } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { supabase } from '@/integrations/supabase/client';
 import { useAuth } from '@/hooks/useAuth';
 import { toast } from 'sonner';
 
 interface Notification {
   id: string;
   type: string;
   title: string;
   message: string;
   data: Record<string, unknown>;
   is_read: boolean;
   created_at: string;
 }
 
 export function useNotifications() {
   const { user } = useAuth();
   const queryClient = useQueryClient();
   const [realtimeEnabled, setRealtimeEnabled] = useState(false);
 
   const { data: notifications, isLoading } = useQuery({
     queryKey: ['notifications', user?.id],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('notifications')
         .select('*')
         .eq('user_id', user?.id)
         .order('created_at', { ascending: false })
         .limit(50);
       if (error) throw error;
       return data as Notification[];
     },
     enabled: !!user?.id,
   });
 
   const unreadCount = notifications?.filter(n => !n.is_read).length || 0;
 
   const markAsRead = useMutation({
     mutationFn: async (notificationId: string) => {
       const { error } = await supabase
         .from('notifications')
         .update({ is_read: true })
         .eq('id', notificationId);
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
     },
   });
 
   const markAllAsRead = useMutation({
     mutationFn: async () => {
       if (!user) return;
       const { error } = await supabase
         .from('notifications')
         .update({ is_read: true })
         .eq('user_id', user.id)
         .eq('is_read', false);
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
     },
   });
 
   // Real-time subscription
   useEffect(() => {
     if (!user?.id || realtimeEnabled) return;
 
     const channel = supabase
       .channel(`notifications-${user.id}`)
       .on(
         'postgres_changes',
         {
           event: 'INSERT',
           schema: 'public',
           table: 'notifications',
           filter: `user_id=eq.${user.id}`,
         },
         (payload) => {
           const newNotification = payload.new as Notification;
           toast(newNotification.title, {
             description: newNotification.message,
           });
           queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
         }
       )
       .subscribe();
 
     setRealtimeEnabled(true);
 
     return () => {
       supabase.removeChannel(channel);
       setRealtimeEnabled(false);
     };
   }, [user?.id, queryClient, realtimeEnabled]);
 
   return {
     notifications,
     isLoading,
     unreadCount,
     markAsRead: markAsRead.mutate,
     markAllAsRead: markAllAsRead.mutate,
   };
 }