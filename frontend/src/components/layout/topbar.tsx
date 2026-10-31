"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TopbarProps } from "./topbar/types";
import { useTopbarProps } from "./topbar/hooks";
import {
  TopbarLeft,
  TopbarRight,
  TopbarMobileTrigger,
  TopbarDefaultContent,
} from "./topbar/containers";
import { TopbarBreadcrumbs } from "./topbar/breadcrumbs";
import { TopbarSearch } from "./topbar/search";
import { TopbarThemeToggle } from "./topbar/theme";
import { TopbarNotifications } from "./topbar/notifications";
import { TopbarTenantBadge } from "./topbar/tenant";

// Re-export all subcomponents, hooks, and types
export * from "./topbar/index";

// ============================================================================
// Main Component: Topbar
// ============================================================================

export function Topbar(props: TopbarProps) {
  const { children, className } = props;
  const resolved = useTopbarProps(props);

  return (
    <header
      role="banner"
      className={cn(
        "sticky top-0 z-30 w-full h-14 md:h-13 shrink-0 flex items-center justify-between px-3.5 sm:px-5 bg-background/95 backdrop-blur-md border-b border-[#E5E5E5] dark:border-[#FFFFFF1A] transition-colors",
        className,
      )}
    >
      {children ?? <TopbarDefaultContent {...resolved} />}
    </header>
  );
}

// Compound component pattern attachment
Topbar.Left = TopbarLeft;
Topbar.Right = TopbarRight;
Topbar.MobileTrigger = TopbarMobileTrigger;
Topbar.Breadcrumbs = TopbarBreadcrumbs;
Topbar.Search = TopbarSearch;
Topbar.ThemeToggle = TopbarThemeToggle;
Topbar.Notifications = TopbarNotifications;
Topbar.Tenant = TopbarTenantBadge;
Topbar.Content = TopbarDefaultContent;
