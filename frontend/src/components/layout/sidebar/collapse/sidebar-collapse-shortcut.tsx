"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarCollapseShortcutProps } from "./types";

export function SidebarCollapseShortcut({
  shortcut = "⌘[",
  className,
}: SidebarCollapseShortcutProps) {
  return (
    <div
      className={cn(
        "h-[18px] px-[5px] rounded-[4px] flex items-center justify-center bg-[#FFFFFF] dark:bg-[#171717] outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] shrink-0 whitespace-nowrap select-none",
        className
      )}
    >
      <span className="text-[9.5px]/[10px] font-mono text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
        {shortcut}
      </span>
    </div>
  );
}

