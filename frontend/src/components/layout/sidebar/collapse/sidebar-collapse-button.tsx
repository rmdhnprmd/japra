"use client";

import * as React from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarCollapseButtonProps } from "./types";
import { SidebarCollapseShortcut } from "./sidebar-collapse-shortcut";

export function SidebarCollapseButton({
  isCollapsed = false,
  onToggleCollapse,
  className,
}: SidebarCollapseButtonProps) {
  return (
    <div className={cn("w-full shrink-0", className)}>
      <button
        type="button"
        onClick={onToggleCollapse}
        title={isCollapsed ? "Expand sidebar (⌘[ / ⌘B)" : "Minimize sidebar (⌘[ / ⌘B)"}
        className={cn(
          "w-full h-[44px] rounded-[8px] flex items-center bg-[#F5F5F5] dark:bg-[#262626] outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] hover:bg-[#EBEBEB] dark:hover:bg-[#303030] transition-colors cursor-pointer overflow-hidden"
        )}
      >
        <div className="w-[44px] h-[44px] flex items-center justify-center shrink-0">
          {isCollapsed ? (
            <PanelLeftOpen className="w-[16px] h-[16px] md:w-[15px] md:h-[15px] text-[#0A0A0A] dark:text-[#FAFAFA] shrink-0" />
          ) : (
            <PanelLeftClose className="w-[16px] h-[16px] md:w-[15px] md:h-[15px] text-[#737373] dark:text-[#A3A3A3] shrink-0" />
          )}
        </div>

        <div
          className={cn(
            "flex items-center min-w-0 flex-1 justify-between transition-all duration-300 ease-in-out overflow-hidden pr-2",
            isCollapsed
              ? "max-w-0 opacity-0 pointer-events-none"
              : "max-w-[180px] opacity-100"
          )}
        >
          <span className="text-[13px]/[17px] md:text-[12px]/[16px] font-sans font-medium text-[#0A0A0A] dark:text-[#FAFAFA] truncate whitespace-nowrap">
            Minimize sidebar
          </span>
          <SidebarCollapseShortcut className="shrink-0 ml-1" />
        </div>
      </button>
    </div>
  );
}

