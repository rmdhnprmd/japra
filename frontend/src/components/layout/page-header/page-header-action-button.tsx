"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderActionButtonProps } from "./types";

export function PageHeaderActionButton({
  label,
  icon: Icon,
  onClick,
  variant = "primary",
  disabled,
  className,
}: PageHeaderActionButtonProps) {
  const isPrimary = variant === "primary";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-[36px] md:h-[32px] rounded-[8px] flex items-center gap-[7px] md:gap-[6px] text-[13.5px]/[normal] md:text-[13px]/[normal] font-sans font-medium tracking-[-0.1px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        isPrimary
          ? "px-[14px] md:px-[14px] md:py-0 bg-[#171717] dark:bg-[#E5E5E5] text-[#FAFAFA] dark:text-[#171717] hover:bg-[#262626] dark:hover:bg-[#FFFFFF] shadow-xs"
          : "px-[13px] md:px-[12px] md:py-0 bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] text-[#0A0A0A] dark:text-[#FAFAFA]",
        className
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            "w-[15px] h-[15px] md:w-[13px] md:h-[13px] shrink-0",
            !isPrimary && "text-[#737373] dark:text-[#A3A3A3]"
          )}
        />
      )}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

