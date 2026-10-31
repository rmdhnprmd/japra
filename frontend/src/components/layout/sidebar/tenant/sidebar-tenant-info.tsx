"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarTenantInfoProps } from "./types";

export function SidebarTenantInfo({
  name,
  plan,
  className,
}: SidebarTenantInfoProps) {
  return (
    <div className={cn("flex flex-col gap-[2px] min-w-0 flex-1", className)}>
      <span className="text-[13px]/[16px] md:text-[12px]/[14px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate whitespace-nowrap">
        {name}
      </span>
      <span className="text-[11.5px]/[14px] md:text-[10.5px]/[13px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] truncate whitespace-nowrap">
        {plan}
      </span>
    </div>
  );
}

