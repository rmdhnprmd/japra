import * as React from "react";
import { BreadcrumbItem, TopbarBreadcrumbsProps } from "./breadcrumbs/types";
import { TopbarSearchProps } from "./search/types";
import { TopbarThemeToggleProps } from "./theme/types";
import {
  TopbarNotificationItem,
  TopbarNotificationsProps,
} from "./notifications/types";
import { TopbarTenant, TopbarTenantProps } from "./tenant/types";
import { TopbarMobileTriggerProps } from "./containers/types";

// ============================================================================
// Domain Re-exports (Backward compatibility & unified access)
// ============================================================================

export * from "./breadcrumbs/types";
export * from "./search/types";
export * from "./theme/types";
export * from "./notifications/types";
export * from "./tenant/types";
export * from "./containers/types";

// ============================================================================
// Main Topbar Props
// ============================================================================

export interface TopbarProps {
  // Modular subcomponent configurations
  mobileTrigger?: TopbarMobileTriggerProps;
  breadcrumbs?: BreadcrumbItem[] | TopbarBreadcrumbsProps;
  tenant?: TopbarTenant | TopbarTenantProps;
  search?: TopbarSearchProps;
  themeToggle?: TopbarThemeToggleProps;
  notifications?: TopbarNotificationItem[] | TopbarNotificationsProps;

  // Custom Slots & Styling
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;

  // Flat Props (for backward compatibility)
  onHomeClick?: () => void;
  onToggleSidebarMobile?: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  onSearchSubmit?: () => void;
  onCommandSearchOpen?: () => void;
  hasNotification?: boolean;
  onNotificationClick?: () => void;
  onNotificationItemClick?: (item: TopbarNotificationItem) => void;
  onMarkAllNotificationsRead?: () => void;
}
