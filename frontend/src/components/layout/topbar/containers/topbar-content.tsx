"use client";

import * as React from "react";
import { TopbarLeft, TopbarRight } from "./topbar-containers";
import { TopbarMobileTrigger } from "./topbar-mobile-trigger";
import { TopbarBreadcrumbs } from "../breadcrumbs";
import { TopbarTenantBadge } from "../tenant";
import { TopbarSearch } from "../search";
import { TopbarThemeToggle } from "../theme";
import { TopbarNotifications } from "../notifications";
import { ResolvedTopbarProps } from "../hooks";

export function TopbarDefaultContent({
  mobileProps,
  breadcrumbProps,
  tenantProps,
  searchProps,
  themeToggleProps,
  notificationProps,
  leftSlot,
  rightSlot,
}: ResolvedTopbarProps) {
  return (
    <>
      {/* Left: Mobile Trigger + Custom Slot + Breadcrumbs */}
      <TopbarLeft>
        <TopbarMobileTrigger {...mobileProps} />
        {leftSlot}
        <TopbarBreadcrumbs {...breadcrumbProps} />
      </TopbarLeft>

      {/* Right: Tenant, Search, Custom Slot, Theme Toggle, Notifications */}
      <TopbarRight>
        {tenantProps && <TopbarTenantBadge {...tenantProps} />}
        <TopbarSearch {...searchProps} />
        {rightSlot}
        <TopbarThemeToggle {...themeToggleProps} />
        <TopbarNotifications {...notificationProps} />
      </TopbarRight>
    </>
  );
}

