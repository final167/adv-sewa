 import { useEffect } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { backend } from '@/integrations/firebase/backend';
 import { useAuth } from '@/hooks/useAuth';
 import { toast } from 'sonner';
import { registerPush } from '@/lib/pushNotifications';
 
 interface Notification {
   id: string;
   type: string;
   title: string;
   message: string;
   data: Record<string, unknown>;
   is_read: boolean;
   created_at: string;
 }
 
 // Free alert on this device: phone/PC pop-up when the app is open in a background tab
// (works without any server; the app must be open or in the background).
export function showSystemAlert(title: string, body: string) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted' || !document.hidden) return;
    new Notification(title, { body, icon: '/favicon.ico', tag: 'advsewa' });
  } catch {
    /* ignore */
  }
}

export async function enableSystemAlerts(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'unsupported';
  }
}

export function useNotifications() {
   const { user } = useAuth();
   const queryClient = useQueryClient();
 
   const { data: notifications, isLoading } = useQuery({
     queryKey: ['notifications', user?.id],
     queryFn: async () => {
       const { data, error } = await backend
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
       const { error } = await backend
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
       const { error } = await backend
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
 
   // Keep this device's push token fresh (only if alerts were already allowed)
   useEffect(() => {
     if (user?.id) void registerPush(user.id);
   }, [user?.id]);
 
   // Real-time subscription
   useEffect(() => {
     if (!user?.id) return;
 
     const channel = backend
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
           showSystemAlert(newNotification.title, newNotification.message);
           queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
         }
       )
       .subscribe();
 
     return () => {
       backend.removeChannel(channel);
     };
   }, [user?.id, queryClient]);
 
   return {
     notifications,
     isLoading,
     unreadCount,
     markAsRead: markAsRead.mutate,
     markAllAsRead: markAllAsRead.mutate,
   };
 }