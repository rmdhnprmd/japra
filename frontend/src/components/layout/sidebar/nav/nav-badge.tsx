"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { NavBadgeProps } from "./types";

export function NavBadge({ badge, isCollapsed = false, className }: NavBadgeProps) {
  if (badge == null) return null;

  if (isCollapsed) {
    return (
      <div
        aria-label={`${badge} notifications`}
        className={cn(
          "w-[5px] h-[5px] absolute right-[9px] top-[6px] rounded-full bg-[#DC2626] dark:bg-[#F43F5E]",
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "h-[18px] px-[6px] rounded-full flex items-center justify-center bg-[#FEF2F2] dark:bg-[#2E1013] text-[#DC2626] dark:text-[#F43F5E] shrink-0",
        className
      )}
    >
      <span className="text-[10px]/[10px] font-mono font-semibold">
        {badge}
      </span>
    </div>
  );
}

