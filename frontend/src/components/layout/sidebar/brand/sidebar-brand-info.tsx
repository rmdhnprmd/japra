"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarBrandInfoProps } from "./types";

export function SidebarBrandInfo({
  brandName = "Japra",
  tagline = "Toko Maju Jaya",
  className,
}: SidebarBrandInfoProps) {
  return (
    <div className={cn("flex flex-col gap-[2px] min-w-0 flex-1", className)}>
      <span className="text-[16px]/[19px] md:text-[15px]/[17px] font-sans font-semibold tracking-[-0.3px] text-[#0A0A0A] dark:text-[#FAFAFA] truncate whitespace-nowrap">
        {brandName}
      </span>
      <span className="text-[12px]/[15px] md:text-[11px]/[14px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] truncate whitespace-nowrap">
        {tagline}
      </span>
    </div>
  );
}

