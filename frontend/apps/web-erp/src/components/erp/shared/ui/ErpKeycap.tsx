import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ErpKeycapProps {
  children: ReactNode;
  className?: string;
}

/**
 * Keyboard shortcut cap shared across command triggers and shortcut hints.
 */
export function ErpKeycap({ children, className }: ErpKeycapProps) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-[20px] items-center justify-center rounded-md border border-line bg-surface-2/80 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-muted",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
