"use client";

import * as React from "react";
import { CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopbarNotificationsHeaderProps {
  unreadCount: number;
  onMarkAllRead: () => void;
  className?: string;
}

export function TopbarNotificationsHeader({
  unreadCount,
  onMarkAllRead,
  className,
}: TopbarNotificationsHeaderProps) {
  return (
    <div
      className={cn(
        "box-border w-full shrink-0 flex flex-row gap-2.5 px-3.5 py-3 sm:p-[13px_16px] justify-between items-center bg-white dark:bg-[#0A0A0A]",
        className,
      )}
    >
      {/* Title & Badge */}
      <div className="flex-1 min-w-0 flex flex-row gap-2 justify-start items-center">
        <div className="text-[13px] sm:text-[13.5px] leading-normal text-[#0A0A0A] dark:text-[#FAFAFA] font-sans font-semibold tracking-[-0.2px] whitespace-nowrap">
          Notifications
        </div>
        {unreadCount > 0 && (
          <div className="w-fit shrink-0 flex flex-row px-1.75 py-0.5 justify-center items-center bg-[#171717] dark:bg-[#FAFAFA] rounded-full">
            <span className="text-[10px] leading-normal text-[#FAFAFA] dark:text-[#0A0A0A] font-mono font-semibold whitespace-nowrap">
              {unreadCount} New
            </span>
          </div>
        )}
      </div>

      {/* Mark All Read Button */}
      <button
        type="button"
        onClick={onMarkAllRead}
        className="w-fit shrink-0 flex flex-row gap-1 px-2 py-1 justify-start items-center bg-[#F5F5F5] dark:bg-[#1A1A1A] outline outline-[#E5E5E5] dark:outline-[#2E2E2E] outline-offset-[-0.5px] rounded-[6px] hover:bg-[#EBEBEB] dark:hover:bg-[#262626] transition-colors cursor-pointer text-[#171717] dark:text-[#FAFAFA] select-none text-[11px] font-sans font-medium"
        title="Mark all notifications as read"
      >
        <CheckCheck className="w-3 h-3 shrink-0 text-[#171717] dark:text-[#FAFAFA]" />
        <span className="whitespace-nowrap">
          Mark all read
        </span>
      </button>
    </div>
  );
}
