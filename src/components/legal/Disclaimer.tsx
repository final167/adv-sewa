import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DisclaimerProps {
  text: string;
  className?: string;
  variant?: 'default' | 'subtle';
}

export function Disclaimer({ text, className, variant = 'default' }: DisclaimerProps) {
  return (
    <div className={cn(
      "flex items-start gap-2 rounded-xl px-3 py-2.5",
      variant === 'default' 
        ? "bg-muted/60 border border-border/50" 
        : "bg-muted/30",
      className
    )}>
      <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
      <p className="text-[11px] text-muted-foreground leading-relaxed">{text}</p>
    </div>
  );
}
