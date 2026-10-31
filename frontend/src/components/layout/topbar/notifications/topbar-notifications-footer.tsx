"use client";

import * as React from "react";
import { Settings2, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopbarNotificationsFooterProps {
  onSettingsClick?: () => void;
  onViewAllClick?: () => void;
  className?: string;
}

export function TopbarNotificationsFooter({
  onSettingsClick,
  onViewAllClick,
  className,
}: TopbarNotificationsFooterProps) {
  return (
    <div
      className={cn(
        "box-border w-full shrink-0 flex flex-row px-3.5 sm:px-4 py-2 sm:py-2.5 justify-between items-center bg-white dark:bg-[#0A0A0A] border-t border-[#E5E5E5] dark:border-[#262626] select-none",
        className,
      )}
    >
      {/* Settings Link */}
      <button
        type="button"
        onClick={onSettingsClick}
        className="w-fit shrink-0 flex flex-row gap-1.25 items-center text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
      >
        <Settings2 className="w-3 h-3 shrink-0" />
        <span className="text-[11px] sm:text-[11.5px] leading-normal font-sans font-medium whitespace-nowrap">
          Notification Settings
        </span>
      </button>

      {/* View All Link */}
      <button
        type="button"
        onClick={onViewAllClick}
        className="w-fit shrink-0 flex flex-row gap-1 items-center text-[#171717] dark:text-[#FAFAFA] hover:opacity-80 transition-opacity cursor-pointer"
      >
        <span className="text-[11px] sm:text-[11.5px] leading-normal font-sans font-semibold whitespace-nowrap">
          View all
        </span>
        <ChevronRight className="w-3 h-3 shrink-0" />
      </button>
    </div>
  );
}
