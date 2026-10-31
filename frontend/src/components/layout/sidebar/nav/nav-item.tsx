"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { SidebarNavItemProps } from "./types";
import { NavBadge } from "./nav-badge";

export function SidebarNavItem({
  item,
  isActive = false,
  isCollapsed = false,
  onSelect,
  className,
}: SidebarNavItemProps) {
  const Icon = item.icon;

  const itemClassName = cn(
    "group relative shrink-0 transition-colors cursor-pointer w-full h-[44px] rounded-[8px] flex items-center overflow-hidden",
    isActive
      ? "bg-[#F5F5F5] dark:bg-[#262626] text-[#171717] dark:text-[#FAFAFA] font-medium"
      : "bg-transparent text-[#737373] dark:text-[#A3A3A3] font-normal hover:bg-[#F5F5F5]/70 dark:hover:bg-[#262626]/70 hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA]",
    className
  );

  const innerContent = (
    <>
      <div className="w-[44px] h-[44px] flex items-center justify-center shrink-0">
        <div className="relative w-[18px] h-[18px] flex items-center justify-center">
          <Icon
            className={cn(
              "w-[17px] h-[17px] md:w-[15px] md:h-[15px] shrink-0 transition-colors",
              isActive
                ? "text-[#171717] dark:text-[#FAFAFA]"
                : "text-[#737373] dark:text-[#A3A3A3] group-hover:text-[#0A0A0A] dark:group-hover:text-[#FAFAFA]"
            )}
          />
          {item.badge != null && (
            <div
              aria-label={`${item.badge} notifications`}
              className={cn(
                "w-[6px] h-[6px] rounded-full bg-[#DC2626] dark:bg-[#F43F5E] absolute -top-0.5 -right-0.5 transition-opacity duration-300 pointer-events-none",
                isCollapsed ? "opacity-100" : "opacity-0"
              )}
            />
          )}
        </div>
      </div>

      <div
        className={cn(
          "flex items-center min-w-0 flex-1 justify-between transition-all duration-300 ease-in-out overflow-hidden pr-2",
          isCollapsed
            ? "max-w-0 opacity-0 pointer-events-none"
            : "max-w-[180px] opacity-100"
        )}
      >
        <span className="text-[13.5px]/[18px] md:text-[13px]/[17px] font-sans flex-1 text-left truncate whitespace-nowrap">
          {item.label}
        </span>

        <NavBadge badge={item.badge} isCollapsed={false} />
      </div>
    </>
  );

  const handleClick = () => {
    onSelect?.(item.id || item.label);
  };

  if (item.href) {
    return (
      <Link
        href={item.href}
        onClick={handleClick}
        title={item.label}
        className={itemClassName}
      >
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title={item.label}
      className={itemClassName}
    >
      {innerContent}
    </button>
  );
}

