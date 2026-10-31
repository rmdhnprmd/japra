"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderTitleProps } from "./types";

export function PageHeaderTitle({
  title = "Page Title",
  subtitle,
  description,
  className,
}: PageHeaderTitleProps) {
  const displaySubtitle = subtitle ?? description;

  return (
    <div className={cn("flex flex-col gap-[3px] md:gap-[4px] min-w-0", className)}>
      <h1 className="text-[18px]/[23px] sm:text-[21px]/[26px] md:text-[24px]/[30px] font-sans font-bold md:font-semibold tracking-[-0.5px] text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
        {title}
      </h1>
      {displaySubtitle && (
        <p className="text-[12px]/[17px] sm:text-[13px]/[18px] md:text-[13px]/[19px] md:tracking-[-0.1px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3]">
          {displaySubtitle}
        </p>
      )}
    </div>
  );
}

