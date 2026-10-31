"use client";

import * as React from "react";
import { EllipsisVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarUserCardProps } from "./types";
import { SidebarUserAvatar } from "./sidebar-user-avatar";
import { SidebarUserInfo } from "./sidebar-user-info";

export function SidebarUserCard({
  user,
  isCollapsed = false,
  onUserClick,
  className,
}: SidebarUserCardProps) {
  return (
    <div
      className={cn(
        "w-full shrink-0 flex items-center border-t border-[#E5E5E5] dark:border-[#FFFFFF1A] pt-3 pb-1 overflow-hidden",
        className
      )}
    >
      <div className="w-[44px] flex items-center justify-center shrink-0">
        <SidebarUserAvatar
          initials={user.initials}
          name={user.name}
          role={user.role}
          onClick={onUserClick}
        />
      </div>

      <div
        className={cn(
          "flex items-center min-w-0 flex-1 justify-between transition-all duration-300 ease-in-out overflow-hidden pr-2",
          isCollapsed
            ? "max-w-0 opacity-0 pointer-events-none"
            : "max-w-[180px] opacity-100"
        )}
      >
        <SidebarUserInfo
          name={user.name}
          role={user.role}
          onClick={onUserClick}
        />
        <button
          type="button"
          onClick={onUserClick}
          title="User options"
          className="w-[22px] h-[22px] md:w-[18px] md:h-[18px] flex items-center justify-center text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] transition-colors rounded-[4px] cursor-pointer shrink-0"
        >
          <EllipsisVertical className="w-[16px] h-[16px] md:w-[14px] md:h-[14px]" />
        </button>
      </div>
    </div>
  );
}

