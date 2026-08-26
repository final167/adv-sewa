import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, FileText, CreditCard, User, ListTodo } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useBackButton } from '@/hooks/useBackButton';
import { cn } from '@/lib/utils';

interface BottomNavProps {
  children: ReactNode;
}

export default function BottomNav({ children }: BottomNavProps) {
  const location = useLocation();
  const { role } = useAuth();
  const { ExitDialog } = useBackButton();

  const advocateLinks = [
    { to: '/advocate', icon: Home, label: 'Home' },
    { to: '/advocate/orders', icon: FileText, label: 'Orders' },
    { to: '/advocate/payments', icon: CreditCard, label: 'Payments' },
    { to: '/advocate/profile', icon: User, label: 'Profile' },
  ];

  const clerkLinks = [
    { to: '/clerk', icon: Home, label: 'Home' },
    { to: '/clerk/tasks', icon: ListTodo, label: 'Tasks' },
    { to: '/clerk/profile', icon: User, label: 'Profile' },
  ];

  const links = role === 'clerk' ? clerkLinks : advocateLinks;

  return (
    <div className="min-h-screen min-h-[100dvh] pb-20 md:pb-0 md:pl-60 page-transition">
      {/* Desktop sidebar navigation */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-60 flex-col bg-card shadow-nav z-50 px-3 py-5 gap-1">
        <div className="flex items-center gap-2 px-3 pb-5">
          <div className="w-9 h-9 rounded-[12px] bg-primary flex items-center justify-center">
            <span className="text-primary-foreground text-sm font-bold">AS</span>
          </div>
          <span className="font-semibold text-[15px]">Adv Sewa</span>
        </div>
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = location.pathname === link.to;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-[14px] text-sm font-medium transition-colors',
                isActive ? 'bg-accent text-primary font-semibold' : 'text-muted-foreground hover:bg-accent/60'
              )}
            >
              <Icon className={cn('w-[20px] h-[20px]', isActive && 'stroke-[2.5px]')} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </aside>

      {children}

      {/* Mobile / tablet bottom navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card shadow-nav z-50 safe-bottom">
        <div className="max-w-[420px] mx-auto flex justify-around items-center h-16">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "flex flex-col items-center justify-center py-1.5 px-4 text-[11px] font-medium transition-all duration-200 min-w-[56px]",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                <div className={cn(
                  "flex items-center justify-center w-8 h-8 rounded-xl transition-all duration-200 mb-0.5",
                  isActive && "bg-accent"
                )}>
                  <Icon className={cn("w-[22px] h-[22px] transition-all duration-200", isActive && "stroke-[2.5px]")} />
                </div>
                <span className={cn(isActive && "font-semibold")}>{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <ExitDialog />
    </div>
  );
}
