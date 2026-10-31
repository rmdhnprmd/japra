"use client";

import * as React from "react";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarMobileTriggerProps } from "./types";

export function TopbarMobileTrigger({
  onClick,
  className,
  "aria-label": ariaLabel = "Buka menu navigasi",
}: TopbarMobileTriggerProps) {
  if (!onClick) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title="Menu"
      className={cn(
        "flex lg:hidden min-w-[40px] min-h-[40px] w-10 h-10 items-center justify-center rounded-[8px] text-[#737373] dark:text-[#A3A3A3] hover:bg-muted/70 active:bg-muted/90 hover:text-foreground active:scale-95 transition-all mr-1.5 cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-primary/50",
        className
      )}
    >
      <Menu className="w-[22px] h-[22px]" />
    </button>
  );
}

