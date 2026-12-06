"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ErpPageSheetProps {
  children: ReactNode;
  /** Optional future right-side widget/detail panel floating beside the main sheet on the gradient canvas. */
  sideSlot?: ReactNode;
  /** Skip default inner padding when a page manages its own internal padding. */
  flush?: boolean;
  /** Class applied to the outer container (or the sheet itself when `sideSlot` is omitted). */
  className?: string;
  /** Class applied to the main `bg-surface` sheet card. */
  sheetClassName?: string;
}

/**
 * Reusable floating `bg-surface` main content sheet rendered over the full-height
 * `.erp-hero-surface` gradient canvas. Automatically fuses with a preceding
 * `ErpFolderTabBar` (zero vertical gap and flush top-left corner when tab 0 is active).
 */
export function ErpPageSheet({
  children,
  sideSlot,
  flush = false,
  className,
  sheetClassName,
}: ErpPageSheetProps) {
  const mainSheetClass = cn(
    "erp-page-sheet-main min-w-0 rounded-[var(--erp-r-card)] bg-surface shadow-[var(--erp-sheet-shadow)]",
    !flush && "p-4 sm:p-5 lg:p-6",
    sheetClassName,
  );

  if (sideSlot) {
    return (
      <div
        className={cn(
          "erp-page-sheet grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] lg:items-start",
          className,
        )}
      >
        <div className={mainSheetClass}>{children}</div>
        <aside className="min-w-0">{sideSlot}</aside>
      </div>
    );
  }

  return <div className={cn("erp-page-sheet", mainSheetClass, className)}>{children}</div>;
}
