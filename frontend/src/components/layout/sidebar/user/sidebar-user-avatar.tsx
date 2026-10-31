"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarUserAvatarProps } from "./types";

export function SidebarUserAvatar({
  initials,
  name,
  role,
  onClick,
  className,
}: SidebarUserAvatarProps) {
  const title = name && role ? `${name} (${role})` : name;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        "w-8 h-8 md:w-7 md:h-7 shrink-0 rounded-full flex items-center justify-center bg-[#171717] dark:bg-[#E5E5E5] text-[#FAFAFA] dark:text-[#171717] cursor-pointer",
        className
      )}
    >
      <span className="text-[11px]/[12px] md:text-[10.5px]/[11px] font-mono font-semibold">
        {initials}
      </span>
    </button>
  );
}

