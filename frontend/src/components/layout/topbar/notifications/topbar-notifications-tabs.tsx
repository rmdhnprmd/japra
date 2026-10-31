"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { NotificationFilterTab } from "./types";

export interface TopbarNotificationsTabsProps {
  activeTab: NotificationFilterTab;
  onTabChange: (tab: NotificationFilterTab) => void;
  totalCount: number;
  unreadCount: number;
  urgentCount: number;
  className?: string;
}

export function TopbarNotificationsTabs({
  activeTab,
  onTabChange,
  totalCount,
  unreadCount,
  urgentCount,
  className,
}: TopbarNotificationsTabsProps) {
  const tabs: { key: NotificationFilterTab; label: string; count: number }[] = [
    { key: "all", label: "All", count: totalCount },
    { key: "unread", label: "Unread", count: unreadCount },
    { key: "urgent", label: "Urgent", count: urgentCount },
  ];

  return (
    <div
      role="tablist"
      aria-label="Filter notifikasi"
      className={cn(
        "box-border w-full shrink-0 flex flex-row gap-1 px-2.5 sm:px-3 py-1.5 justify-start items-center bg-[#F5F5F5] dark:bg-[#141414] border-y border-[#E5E5E5] dark:border-[#262626] overflow-x-auto no-scrollbar",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={cn(
              "w-fit shrink-0 flex flex-row px-2 sm:px-2.5 py-1 justify-center items-center rounded-[6px] transition-colors cursor-pointer select-none",
              isActive
                ? "bg-[#FFFFFF] dark:bg-[#1F1F1F] outline outline-[#E5E5E5] dark:outline-[#333333] outline-offset-[-0.5px] shadow-xs text-[#0A0A0A] dark:text-[#FAFAFA] font-semibold"
                : "text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5 font-medium",
            )}
          >
            <span className="text-[11px] sm:text-[11.5px] leading-normal font-sans whitespace-nowrap">
              {tab.label} ({tab.count})
            </span>
          </button>
        );
      })}
    </div>
  );
}
