"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarBrandProps } from "./types";
import { SidebarBrandLogo } from "./sidebar-brand-logo";
import { SidebarBrandInfo } from "./sidebar-brand-info";

export function SidebarBrand({
  brandName = "Japra",
  tagline = "Toko Maju Jaya",
  isCollapsed = false,
  className,
}: SidebarBrandProps) {
  return (
    <div
      className={cn(
        "w-full h-[44px] shrink-0 flex items-center overflow-hidden",
        className
      )}
    >
      <div className="w-[44px] h-[44px] flex items-center justify-center shrink-0">
        <SidebarBrandLogo brandName={brandName} />
      </div>

      <div
        className={cn(
          "flex flex-col min-w-0 flex-1 overflow-hidden transition-all duration-300 ease-in-out pr-2",
          isCollapsed
            ? "max-w-0 opacity-0 pointer-events-none"
            : "max-w-[160px] opacity-100"
        )}
      >
        <SidebarBrandInfo brandName={brandName} tagline={tagline} />
      </div>
    </div>
  );
}

