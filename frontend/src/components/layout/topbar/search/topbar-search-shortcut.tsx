"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TopbarSearchShortcutProps {
  onClick?: () => void;
  className?: string;
  label?: string;
}

export function TopbarSearchShortcut({
  onClick,
  className,
  label = "⌘K",
}: TopbarSearchShortcutProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "w-fit shrink-0 h-fit flex items-center px-[5px] py-[1px] rounded-[4px] bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] cursor-pointer",
        className
      )}
      title="Tekan ⌘K untuk mencari"
    >
      <span className="text-[9.5px]/[normal] font-mono text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

