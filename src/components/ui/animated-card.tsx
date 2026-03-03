import * as React from "react";
import { cn } from "@/lib/utils";

interface AnimatedCardProps extends React.HTMLAttributes<HTMLDivElement> {
  index?: number;
  baseDelay?: number;
}

const AnimatedCard = React.forwardRef<HTMLDivElement, AnimatedCardProps>(
  ({ className, index = 0, baseDelay = 60, style, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("animate-slide-up opacity-0 [animation-fill-mode:forwards]", className)}
      style={{
        animationDelay: `${index * baseDelay}ms`,
        ...style,
      }}
      {...props}
    />
  )
);
AnimatedCard.displayName = "AnimatedCard";

export { AnimatedCard };
