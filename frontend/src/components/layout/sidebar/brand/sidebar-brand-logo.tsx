"use client";

import * as React from "react";
import { Blocks } from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarBrandLogoProps } from "./types";

export function SidebarBrandLogo({
  brandName = "Japra",
  className,
}: SidebarBrandLogoProps) {
  return (
    <div
      title={brandName}
      className={cn(
        "w-[32px] h-[32px] md:w-[28px] md:h-[28px] shrink-0 rounded-[7px] md:rounded-[6px] flex items-center justify-center bg-[#171717] dark:bg-[#E5E5E5] text-[#FAFAFA] dark:text-[#171717] shadow-xs",
        className
      )}
    >
      <Blocks className="w-[18px] h-[18px] md:w-[15px] md:h-[15px]" />
    </div>
  );
}

