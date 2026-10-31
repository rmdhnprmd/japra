import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "outline" | "destructive" | "warning";
  size?: "sm" | "md";
  isMono?: boolean;
}

/**
 * Japra ERP Badge Component (CMP-001 / CMP-005)
 *
 * Implements DS-000 shadcn Foundation v4.0 Nova style:
 * - Variants: default, secondary, outline, destructive, warning
 * - Supports isMono for SKU/invoice/counter metadata
 */
export function Badge({
  className,
  variant = "secondary",
  size = "sm",
  isMono = false,
  ...props
}: BadgeProps) {
  const baseStyles =
    "inline-flex items-center font-medium transition-colors select-none";

  const variantStyles = {
    default: "bg-primary text-primary-foreground border-transparent",
    secondary: "bg-secondary text-secondary-foreground border-transparent",
    outline: "border border-border bg-background text-foreground",
    destructive:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50",
    warning:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/50",
  };

  const sizeStyles = {
    sm: "px-2 py-0.5 text-[11px] rounded-[4px] gap-1",
    md: "px-2.5 py-1 text-[12px] rounded-[6px] gap-1.5",
  };

  return (
    <div
      className={cn(
        baseStyles,
        variantStyles[variant],
        sizeStyles[size],
        isMono ? "font-mono tracking-tight" : "font-sans",
        className
      )}
      {...props}
    />
  );
}

