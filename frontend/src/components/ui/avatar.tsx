import * as React from "react";
import { cn } from "@/lib/utils";

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  initials: string;
  size?: "sm" | "md";
}

/**
 * Japra ERP Avatar Component (CMP-005)
 *
 * Implements DS-000 Foundation Spec:
 * - 28x28px circular avatar with 2px ring
 * - Centered JetBrains Mono 10.5px initials
 */
export function Avatar({
  initials,
  size = "sm",
  className,
  ...props
}: AvatarProps) {
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-muted font-mono font-medium text-foreground ring-2 ring-background select-none",
        size === "sm"
          ? "h-[28px] w-[28px] text-[10.5px]"
          : "h-[36px] w-[36px] text-[12px]",
        className
      )}
      {...props}
    >
      {initials}
    </div>
  );
}

export function AvatarGroup({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center -space-x-1.5", className)}
      {...props}
    >
      {children}
    </div>
  );
}

