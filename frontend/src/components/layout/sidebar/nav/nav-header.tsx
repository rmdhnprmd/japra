"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { NavHeaderProps } from "./types";

export function NavHeader({
  label,
  isCollapsed = false,
  className,
}: NavHeaderProps) {
  if (!label) return null;

  return (
    <div
      className={cn(
        "w-full shrink-0 overflow-hidden transition-all duration-300 ease-in-out",
        isCollapsed
          ? "h-0 opacity-0 p-0 pointer-events-none"
          : "h-[22px] opacity-100 p-[6px_8px_4px_8px]",
        className
      )}
    >
      <span className="text-[11px]/[12px] md:text-[10px]/[10px] font-mono font-semibold tracking-[0.8px] text-[#737373] dark:text-[#A3A3A3] uppercase whitespace-nowrap block">
        {label}
      </span>
    </div>
  );
}

