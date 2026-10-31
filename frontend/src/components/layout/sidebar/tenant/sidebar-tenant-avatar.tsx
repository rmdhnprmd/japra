"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarTenantAvatarProps } from "./types";

export function SidebarTenantAvatar({
  initials,
  className,
}: SidebarTenantAvatarProps) {
  return (
    <div
      className={cn(
        "w-[28px] h-[28px] md:w-[24px] md:h-[24px] shrink-0 rounded-[6px] flex items-center justify-center bg-[#F5F5F5] dark:bg-[#262626]",
        className
      )}
    >
      <span className="text-[11.5px]/[12px] md:text-[10.5px]/[11px] font-mono font-bold tracking-[0.2px] text-[#171717] dark:text-[#E5E5E5]">
        {initials}
      </span>
    </div>
  );
}

