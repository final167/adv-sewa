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
    <div className="min-h-screen min-h-[100dvh] pb-20 page-transition">
      {children}
      <nav className="fixed bottom-0 left-0 right-0 bg-card shadow-nav z-50 safe-bottom">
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