"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TopbarNotificationItem } from "./types";
import { TopbarNotificationsItem } from "./topbar-notifications-item";

export interface TopbarNotificationsListProps {
  items: TopbarNotificationItem[];
  onItemClick: (item: TopbarNotificationItem) => void;
  onActionClick?: (e: React.MouseEvent, item: TopbarNotificationItem) => void;
  className?: string;
  emptyMessage?: string;
}

export function TopbarNotificationsList({
  items,
  onItemClick,
  onActionClick,
  className,
  emptyMessage = "No notifications found",
}: TopbarNotificationsListProps) {
  if (items.length === 0) {
    return (
      <div className="py-12 px-6 text-center text-[#737373] dark:text-[#A3A3A3] text-[12px] font-sans">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "w-full max-h-[280px] sm:max-h-[360px] overflow-y-auto divide-y divide-[#E5E5E5] dark:divide-[#262626] overscroll-y-contain touch-pan-y",
        className
      )}
    >
      {items.map((notif) => (
        <TopbarNotificationsItem
          key={notif.id}
          item={notif}
          onClick={onItemClick}
          onActionClick={onActionClick}
        />
      ))}
    </div>
  );
}
