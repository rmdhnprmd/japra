"use client";

import * as React from "react";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarTenantSwitcherProps } from "./types";
import { SidebarTenantAvatar } from "./sidebar-tenant-avatar";
import { SidebarTenantInfo } from "./sidebar-tenant-info";

export function SidebarTenantSwitcher({
  tenant,
  isCollapsed = false,
  onTenantClick,
  className,
}: SidebarTenantSwitcherProps) {
  return (
    <div className={cn("w-full shrink-0", className)}>
      <button
        type="button"
        onClick={onTenantClick}
        title={`${tenant.name} (${tenant.plan})`}
        className={cn(
          "w-full h-[44px] flex items-center rounded-[8px] bg-[#F5F5F5] dark:bg-[#262626] outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] hover:bg-[#EBEBEB] dark:hover:bg-[#303030] transition-colors cursor-pointer text-left overflow-hidden"
        )}
      >
        <div className="w-[44px] h-[44px] flex items-center justify-center shrink-0">
          <SidebarTenantAvatar initials={tenant.initials} isCollapsed={isCollapsed} />
        </div>

        <div
          className={cn(
            "flex items-center min-w-0 flex-1 justify-between transition-all duration-300 ease-in-out overflow-hidden pr-2",
            isCollapsed
              ? "max-w-0 opacity-0 pointer-events-none"
              : "max-w-[160px] opacity-100"
          )}
        >
          <SidebarTenantInfo name={tenant.name} plan={tenant.plan} />
          <ChevronsUpDown className="w-[15px] h-[15px] md:w-[13px] md:h-[13px] text-[#737373] dark:text-[#A3A3A3] shrink-0 ml-1" />
        </div>
      </button>
    </div>
  );
}

