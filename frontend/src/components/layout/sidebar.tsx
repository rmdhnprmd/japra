"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SidebarProps, DEFAULT_NAV_ITEMS } from "./sidebar/types";
import { SidebarBrand } from "./sidebar/sidebar-brand";
import { SidebarTenantSwitcher } from "./sidebar/sidebar-tenant-switcher";
import { SidebarNav } from "./sidebar/sidebar-nav";
import { SidebarCollapseButton } from "./sidebar/sidebar-collapse-button";
import { SidebarUserCard } from "./sidebar/sidebar-user-card";

// Re-export all subcomponents and types
export * from "./sidebar/index";

export function Sidebar({
  isCollapsed = false,
  onToggleCollapse,
  activeItem = "Dashboard",
  onSelectItem,
  brandName = "Japra",
  tagline = "Toko Maju Jaya",
  tenant = {
    name: "Toko Maju Jaya",
    plan: "Starter plan",
    initials: "TM",
  },
  onTenantClick,
  user = {
    name: "Hendra Pratama",
    role: "Tenant Admin",
    initials: "HP",
  },
  onUserClick,
  navItems = DEFAULT_NAV_ITEMS,
  sectionLabel,
  children,
  className,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "flex flex-col gap-[10px] md:gap-[8px] h-screen shrink-0 bg-[#FAFAFA] dark:bg-[#171717] border-r border-[#E5E5E5] dark:border-[#FFFFFF1A] select-none overflow-hidden p-[16px_12px]",
        "w-[240px] max-w-[78vw]",
        "lg:max-w-none lg:transition-[width] lg:duration-300 lg:ease-in-out",
        isCollapsed ? "lg:w-[68px]" : "lg:w-[240px]",
        className
      )}
    >
      {children ? (
        children
      ) : (
        <>
          {/* 1. Brand Section */}
          <SidebarBrand
            brandName={brandName}
            tagline={tagline}
            isCollapsed={isCollapsed}
          />

          {/* 2. Tenant Switcher */}
          <SidebarTenantSwitcher
            tenant={tenant}
            isCollapsed={isCollapsed}
            onTenantClick={onTenantClick}
          />

          {/* 3. Section Divider */}
          <div className="w-full h-[1px] shrink-0 bg-[#E5E5E5] dark:bg-[#FFFFFF1A]" />

          {/* 4. Nav Section */}
          <SidebarNav
            navItems={navItems}
            activeItem={activeItem}
            isCollapsed={isCollapsed}
            sectionLabel={sectionLabel}
            onSelectItem={onSelectItem}
          />

          {/* 5. Spacer */}
          <div className="flex-1 min-h-0" />

          {/* 6. Toggle Minimize / Expand Row */}
          <SidebarCollapseButton
            isCollapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
            className="hidden lg:block"
          />

          {/* 7. User Card */}
          <SidebarUserCard
            user={user}
            isCollapsed={isCollapsed}
            onUserClick={onUserClick}
          />
        </>
      )}
    </aside>
  );
}
