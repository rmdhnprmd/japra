"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarTenantProps } from "./types";

export function TopbarTenantBadge({
  tenant,
  name,
  branch,
  onClick,
  className,
}: TopbarTenantProps) {
  const tenantName = name ?? tenant?.name;
  const tenantBranch = branch ?? tenant?.branch;
  const handleClick = onClick ?? tenant?.onClick;

  if (!tenantName) return null;

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "hidden md:flex h-[32px] px-[10px] items-center gap-[8px] rounded-[8px] bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer text-[12px] font-sans",
        className
      )}
      title="Ganti Cabang / Tenant"
    >
      <Building2 className="w-[14px] h-[14px] text-[#0A0A0A] dark:text-[#FAFAFA] shrink-0" />
      <span className="font-semibold whitespace-nowrap">{tenantName}</span>
      {tenantBranch && (
        <span className="text-[#737373] dark:text-[#A3A3A3] font-normal whitespace-nowrap">
          {tenantBranch.startsWith("(") ? tenantBranch : `(${tenantBranch})`}
        </span>
      )}
    </button>
  );
}

