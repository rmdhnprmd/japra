"use client";

import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

interface NotificationsPopoverFooterProps {
  totalCount: number;
  canScrollDown: boolean;
}

export function NotificationsPopoverFooter({
  totalCount,
  canScrollDown,
}: NotificationsPopoverFooterProps) {
  if (totalCount === 0) {
    return null;
  }

  return (
    <div className="flex items-center justify-between border-t border-line bg-surface/40 px-4 py-2 text-[11px] text-muted">
      <span className="font-mono text-[10.5px] tabular-nums text-muted/80">
        {totalCount} recent
      </span>
      <span
        aria-hidden={!canScrollDown}
        className={cn(
          "inline-flex items-center gap-1 text-[11px] font-medium text-muted/85 transition-opacity duration-200",
          canScrollDown ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        Scroll for more
        <CaretDown weight="bold" className="size-3" aria-hidden />
      </span>
    </div>
  );
}
