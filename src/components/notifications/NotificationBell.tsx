 import { useState } from 'react';
 import { useNavigate } from 'react-router-dom';
 import { useNotifications } from '@/hooks/useNotifications';
 import { Button } from '@/components/ui/button';
 import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
 import { ScrollArea } from '@/components/ui/scroll-area';
 import { Bell, CheckCheck, Loader2 } from 'lucide-react';
 import { format } from 'date-fns';
 
 
 export function NotificationBell() {
   const { notifications, isLoading, unreadCount, markAsRead, markAllAsRead } = useNotifications();
   const [open, setOpen] = useState(false);
   const navigate = useNavigate();

 
   return (
     <Popover open={open} onOpenChange={setOpen}>
       <PopoverTrigger asChild>
         <Button variant="ghost" size="icon" className="relative">
           <Bell className="w-5 h-5" />
           {unreadCount > 0 && (
             <span className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-destructive-foreground text-xs rounded-full flex items-center justify-center">
               {unreadCount > 9 ? '9+' : unreadCount}
             </span>
           )}
         </Button>
       </PopoverTrigger>
       <PopoverContent align="end" className="w-80 p-0">
         <div className="flex items-center justify-between p-3 border-b">
           <h4 className="font-semibold">Notifications</h4>
           {unreadCount > 0 && (
             <Button variant="ghost" size="sm" onClick={() => markAllAsRead()}>
               <CheckCheck className="w-4 h-4 mr-1" />
               Mark all read
             </Button>
           )}
         </div>
         <ScrollArea className="h-80">
           {isLoading ? (
             <div className="flex justify-center py-8">
               <Loader2 className="w-5 h-5 animate-spin" />
             </div>
           ) : notifications?.length === 0 ? (
             <div className="text-center py-8 text-muted-foreground">
               <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
               <p className="text-sm">No notifications</p>
             </div>
           ) : (
             <div className="divide-y">
               {notifications?.map((notification) => (
                 <div
                   key={notification.id}
                   className={`p-3 hover:bg-muted/50 cursor-pointer ${!notification.is_read ? 'bg-primary/5' : ''}`}
                   onClick={() => {
                     if (!notification.is_read) markAsRead(notification.id);
                   }}
                 >
                   <div className="flex items-start gap-2">
                     {!notification.is_read && (
                       <span className="w-2 h-2 mt-2 rounded-full bg-primary flex-shrink-0" />
                     )}
                     <div className="min-w-0 flex-1">
                       <p className="font-medium text-sm truncate">{notification.title}</p>
                       <p className="text-xs text-muted-foreground line-clamp-2">{notification.message}</p>
                       <p className="text-xs text-muted-foreground mt-1">
                         {format(new Date(notification.created_at), 'dd MMM, hh:mm a')}
                       </p>
                     </div>
                   </div>
                 </div>
               ))}
             </div>
           )}
         </ScrollArea>
         <div className="border-t p-2">
           <Button
             variant="ghost"
             size="sm"
             className="w-full text-xs"
             onClick={() => { setOpen(false); navigate('/notifications'); }}
           >
             View all notifications
           </Button>
         </div>
       </PopoverContent>

     </Popover>
   );
 }