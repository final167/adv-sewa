import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { NotificationBell } from '@/components/notifications/NotificationBell';

interface NativeHeaderProps {
  title: string;
  subtitle?: string;
  leftAction?: ReactNode;
  rightAction?: ReactNode;
  className?: string;
  wide?: boolean;
}

export function NativeHeader({ title, subtitle, leftAction, rightAction, className, wide }: NativeHeaderProps) {
  const { user } = useAuth();

  return (
    <div className={cn(
      "sticky top-0 z-20 bg-primary text-primary-foreground safe-top",
      className
    )}>
      <div className={cn(
        "mx-auto px-4 py-3 flex items-center justify-between min-h-[56px]",
        wide ? "max-w-7xl" : "max-w-[420px]"
      )}>

        <div className="flex items-center gap-3 flex-1 min-w-0">
          {leftAction}
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-primary-foreground truncate">{title}</h1>
            {subtitle && (
              <p className="text-xs text-primary-foreground/70 truncate">{subtitle}</p>
            )}
          </div>
        </div>
        {(user || rightAction) && (
          <div className="flex items-center gap-1 ml-2">
            {user && <NotificationBell />}
            {rightAction}
          </div>
        )}
      </div>
    </div>
  );
}