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
    <div className="min-h-screen pb-16 page-transition">
      {children}
      <nav className="fixed bottom-0 left-0 right-0 bg-card/80 backdrop-blur-xl border-t border-white/40 shadow-xl z-50">
        <div className="max-w-md mx-auto flex justify-around">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "flex flex-col items-center py-2.5 px-4 text-xs transition-all",
                  isActive 
                    ? "text-primary font-medium" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("w-5 h-5 mb-1", isActive && "scale-110")} />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <ExitDialog />
    </div>
  );
}
