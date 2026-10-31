import * as React from "react";
import { cn } from "@/lib/utils";

export interface KbdProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
}

/**
 * Japra ERP Keyboard Badge Component (CMP-004 & Section 12.1)
 *
 * Implements JetBrains Mono keyboard badge for ERP desktop shortcuts (⌘K, ⌘[, F2, etc.)
 */
export function Kbd({ className, children, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[20px] min-w-[20px] items-center justify-center rounded-[4px] border border-border bg-muted/80 px-1.5 font-mono text-[10.5px] font-medium text-muted-foreground shadow-xs select-none",
        className
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}

