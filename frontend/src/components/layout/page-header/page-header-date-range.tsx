"use client";

import * as React from "react";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeaderDateRangeProps } from "./types";

export function PageHeaderDateRange({
  dateRange,
  onClick,
  className,
}: PageHeaderDateRangeProps) {
  if (!dateRange) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      title={`Selected range: ${dateRange}`}
      className={cn(
        "h-[36px] md:h-[32px] px-[13px] md:px-[12px] md:py-0 rounded-[8px] flex items-center gap-[7px] md:gap-[6px] bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer",
        className
      )}
    >
      <Calendar className="w-[15px] h-[15px] md:w-[13px] md:h-[13px] text-[#737373] dark:text-[#A3A3A3] shrink-0" />
      <span className="text-[13.5px]/[normal] md:text-[13px]/[normal] font-sans font-medium tracking-[-0.1px] text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
        {dateRange}
      </span>
    </button>
  );
}

