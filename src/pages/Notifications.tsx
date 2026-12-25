import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications, enableSystemAlerts } from '@/hooks/useNotifications';
import { registerPush } from '@/lib/pushNotifications';
import { useState } from 'react';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, CheckCheck, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { user, role, loading: authLoading } = useAuth();
  const { notifications, isLoading, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [perm, setPerm] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const handleClick = (n: { id: string; is_read: boolean; type?: string; data: Record<string, unknown> }) => {
    if (!n.is_read) markAsRead(n.id);
    if ((n as { type?: string }).type?.startsWith('referral')) {
      if (role === 'admin') navigate('/admin');
      else navigate(role === 'clerk' ? '/clerk/profile' : '/advocate/profile');
      return;
    }
    const orderId = (n.data as { order_id?: string })?.order_id;
    if (orderId && role === 'advocate') {
      navigate(`/advocate/orders/${orderId}`);
    } else if (orderId && role === 'clerk') {
      navigate('/clerk/tasks');
    } else if (orderId && role === 'admin') {
      navigate('/admin');
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-background">
      <NativeHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        leftAction={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            className="text-primary-foreground hover:bg-primary-foreground/10 -ml-2"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
        }
        rightAction={
          unreadCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markAllAsRead()}
              className="text-primary-foreground hover:bg-primary-foreground/10 text-xs"
            >
              <CheckCheck className="w-4 h-4 mr-1" /> Read all
            </Button>
          ) : undefined
        }
      />

      <div className="max-w-[420px] mx-auto px-3 py-3">
        {perm === 'default' && (
          <div className="mb-3 rounded-lg border bg-card p-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Naye order/payment update ka pop-up alert chalu karein.</p>
            <Button size="sm" onClick={async () => { const r = await enableSystemAlerts(); setPerm(r); if (r === 'granted' && user) void registerPush(user.id); }}>Turn on</Button>
          </div>
        )}
        {authLoading || isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : !user ? (
          <div className="text-center py-20 text-muted-foreground">
            <Bell className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm mb-3">Please log in to view notifications.</p>
            <Button size="sm" onClick={() => navigate('/login')}>Go to Login</Button>
          </div>
        ) : !notifications || notifications.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <Bell className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">No notifications yet.</p>
            <p className="text-xs mt-1">We'll let you know when something happens.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={`w-full text-left p-3 rounded-2xl border bg-card transition active:scale-[0.99] ${
                  !n.is_read ? 'border-primary/30 bg-primary/5' : 'border-border'
                }`}
              >
                <div className="flex items-start gap-2">
                  {!n.is_read && (
                    <span className="w-2 h-2 mt-2 rounded-full bg-primary flex-shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{n.message}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {format(new Date(n.created_at), 'dd MMM yyyy, hh:mm a')}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
