"use client";

import * as React from "react";
import {
  TriangleAlert,
  BadgeCheck,
  Receipt,
  CloudCheck,
  ArrowUpRight,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarNotificationItem } from "./types";

export interface TopbarNotificationsItemProps {
  item: TopbarNotificationItem;
  onClick: (item: TopbarNotificationItem) => void;
  onActionClick?: (e: React.MouseEvent, item: TopbarNotificationItem) => void;
  className?: string;
}

function ItemIcon({ type }: { type?: TopbarNotificationItem["type"] }) {
  switch (type) {
    case "alert":
    case "warning":
      return (
        <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center bg-[#FEF2F2] dark:bg-[#EF4444]/15 rounded-[7px] sm:rounded-[8px]">
          <TriangleAlert className="w-3.5 h-3.5 sm:w-3.75 sm:h-3.75 text-[#E7000B]" />
        </div>
      );
    case "success":
      return (
        <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center bg-[#ECFDF5] dark:bg-[#10B981]/15 rounded-[7px] sm:rounded-[8px]">
          <BadgeCheck className="w-3.5 h-3.5 sm:w-3.75 sm:h-3.75 text-[#0D9488] dark:text-[#2DD4BF]" />
        </div>
      );
    case "info":
      return (
        <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center bg-[#EFF6FF] dark:bg-[#3B82F6]/15 rounded-[7px] sm:rounded-[8px]">
          <Receipt className="w-3.5 h-3.5 sm:w-3.75 sm:h-3.75 text-[#1E40AF] dark:text-[#60A5FA]" />
        </div>
      );
    case "system":
    default:
      return (
        <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center bg-[#F5F5F5] dark:bg-[#262626] rounded-[7px] sm:rounded-[8px]">
          <CloudCheck className="w-3.5 h-3.5 sm:w-3.75 sm:h-3.75 text-[#737373] dark:text-[#A3A3A3]" />
        </div>
      );
  }
}

function ActionIcon({ icon }: { icon?: TopbarNotificationItem["actionIcon"] }) {
  if (icon === "file-text") {
    return (
      <FileText className="w-2.75 h-2.75 text-[#171717] dark:text-[#FAFAFA]" />
    );
  }
  return (
    <ArrowUpRight className="w-2.75 h-2.75 text-[#171717] dark:text-[#FAFAFA]" />
  );
}

export function TopbarNotificationsItem({
  item,
  onClick,
  onActionClick,
  className,
}: TopbarNotificationsItemProps) {
  return (
    <div
      onClick={() => onClick(item)}
      className={cn(
        "box-border w-full shrink-0 flex flex-row gap-2.5 sm:gap-3 p-3 sm:p-[13px_16px] justify-start items-start bg-white dark:bg-[#0A0A0A] hover:bg-[#F9FAFB] dark:hover:bg-[#141414] transition-colors duration-150 ease-in-out border-[#E5E5E5] dark:border-[#262626] cursor-pointer group text-left select-none touch-manipulation",
        className,
      )}
    >
      {/* Dot Column */}
      <div className="w-1.5 shrink-0 h-4 sm:h-4.5 flex items-center justify-center pt-0.5">
        <div
          className={cn(
            "w-1.5 h-1.5 shrink-0 bg-[#E7000B] rounded-full transition-opacity duration-150 ease-in-out",
            !item.isRead ? "opacity-100" : "opacity-0"
          )}
        />
      </div>

      {/* Icon Container */}
      <ItemIcon type={item.type} />

      {/* Body */}
      <div className="flex-1 min-w-0 flex flex-col gap-1 justify-start items-start">
        {/* Title Row */}
        <div className="w-full flex flex-row gap-1.5 justify-between items-start">
          <div className="text-[12px] sm:text-[12.5px] leading-snug text-[#0A0A0A] dark:text-[#FAFAFA] font-sans font-semibold tracking-[-0.15px] truncate">
            {item.title}
          </div>
          <div className="text-[10.5px] sm:text-[11px] leading-normal text-[#737373] dark:text-[#A3A3A3] font-sans font-normal shrink-0 whitespace-nowrap pt-0.5">
            {item.time}
          </div>
        </div>

        {/* Description */}
        <div className="text-[11px] sm:text-[11.5px] leading-relaxed sm:leading-4 text-[#737373] dark:text-[#A3A3A3] font-sans font-normal line-clamp-2">
          {item.message}
        </div>

        {/* Action Button */}
        {item.actionText && (
          <button
            type="button"
            onClick={(e) =>
              onActionClick ? onActionClick(e, item) : e.stopPropagation()
            }
            className="w-fit h-fit shrink-0 mt-0.5 flex flex-row gap-1.25 px-2.5 py-1 justify-start items-center bg-[#F5F5F5] dark:bg-[#1A1A1A] outline outline-[#E5E5E5] dark:outline-[#2E2E2E] outline-offset-[-0.5px] rounded-[6px] hover:bg-[#EBEBEB] dark:hover:bg-[#262626] active:scale-95 transition-all duration-200 ease-in-out cursor-pointer touch-manipulation"
          >
            <span className="text-[10.5px] sm:text-[11px] leading-normal text-[#171717] dark:text-[#FAFAFA] font-sans font-medium whitespace-nowrap">
              {item.actionText}
            </span>
            <ActionIcon icon={item.actionIcon} />
          </button>
        )}
      </div>
    </div>
  );
}
