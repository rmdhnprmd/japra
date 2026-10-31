"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarNavProps } from "./types";
import { SidebarNavItem } from "./nav-item";
import { NavHeader } from "./nav-header";

export function SidebarNav({
  navItems,
  activeItem,
  isCollapsed = false,
  sectionLabel,
  onSelectItem,
  className,
}: SidebarNavProps) {
  return (
    <nav
      aria-label="Sidebar Navigation"
      className={cn(
        "w-full flex flex-col gap-[3px] shrink-0 overflow-y-auto overflow-x-hidden no-scrollbar",
        className
      )}
    >
      <NavHeader label={sectionLabel} isCollapsed={isCollapsed} />

      {navItems.map((item) => {
        const isActive = Boolean(
          activeItem === item.label ||
          (item.id && activeItem === item.id) ||
          (item.href && activeItem === item.href)
        );

        return (
          <SidebarNavItem
            key={item.id || item.label}
            item={item}
            isActive={isActive}
            isCollapsed={isCollapsed}
            onSelect={onSelectItem}
          />
        );
      })}
    </nav>
  );
}

