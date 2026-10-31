"use client";

import * as React from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopbarNotificationsTriggerProps {
  isOpen: boolean;
  unreadCount: number;
  showDot: boolean;
  onClick: () => void;
  className?: string;
}

export function TopbarNotificationsTrigger({
  isOpen,
  unreadCount,
  showDot,
  onClick,
  className,
}: TopbarNotificationsTriggerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={
        unreadCount > 0
          ? `Notifications (${unreadCount} unread)`
          : "Notifications"
      }
      title="Notifications"
      className={cn(
        "w-[36px] h-[36px] sm:w-[32px] sm:h-[32px] rounded-[8px] flex items-center justify-center bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] active:scale-95 transition-all duration-150 ease-in-out relative cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-primary/50 select-none",
        isOpen && "bg-[#F5F5F5] dark:bg-[#262626] outline-[#D4D4D4] dark:outline-[#333333]",
        className
      )}
    >
      <Bell
        className={cn(
          "w-[17px] h-[17px] sm:w-[15px] sm:h-[15px] transition-colors duration-150 ease-in-out",
          isOpen
            ? "text-[#0A0A0A] dark:text-[#FAFAFA]"
            : "text-[#737373] dark:text-[#A3A3A3]"
        )}
      />
      {showDot && (
        <span
          aria-hidden="true"
          className="w-[7px] h-[7px] sm:w-[6px] sm:h-[6px] absolute right-[7px] top-[7px] sm:right-[6.5px] sm:top-[6.5px] rounded-full bg-[#E7000B] ring-2 ring-background pointer-events-none"
        />
      )}
    </button>
  );
}
