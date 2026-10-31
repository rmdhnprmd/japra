import * as React from "react";
import {
  TopbarProps,
  TopbarBreadcrumbsProps,
  TopbarTenantProps,
  TopbarTenant,
  TopbarSearchProps,
  TopbarThemeToggleProps,
  TopbarNotificationsProps,
  TopbarMobileTriggerProps,
} from "../types";

export interface ResolvedTopbarProps {
  mobileProps: TopbarMobileTriggerProps;
  breadcrumbProps: TopbarBreadcrumbsProps;
  tenantProps?: TopbarTenantProps;
  searchProps: TopbarSearchProps;
  themeToggleProps: TopbarThemeToggleProps;
  notificationProps: TopbarNotificationsProps;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

/**
 * Normalizes both modular and legacy flat props passed to Topbar.
 */
export function useTopbarProps(props: TopbarProps): ResolvedTopbarProps {
  const {
    // Modular subcomponent configurations
    mobileTrigger,
    breadcrumbs,
    tenant,
    search,
    themeToggle,
    notifications,

    // Custom Slots
    leftSlot,
    rightSlot,

    // Flat Props (for backward compatibility)
    onHomeClick,
    onToggleSidebarMobile,
    isDarkMode = false,
    onToggleDarkMode,
    searchPlaceholder = "Search anything…",
    searchValue,
    onSearchChange,
    onSearchSubmit,
    onCommandSearchOpen,
    hasNotification = true,
    onNotificationClick,
    onNotificationItemClick,
    onMarkAllNotificationsRead,
  } = props;

  // 1. Breadcrumbs
  const breadcrumbProps: TopbarBreadcrumbsProps = React.useMemo(() => {
    return Array.isArray(breadcrumbs)
      ? { items: breadcrumbs, onHomeClick }
      : {
          items: breadcrumbs?.items ?? breadcrumbs?.breadcrumbs,
          onHomeClick: breadcrumbs?.onHomeClick ?? onHomeClick,
          className: breadcrumbs?.className,
        };
  }, [breadcrumbs, onHomeClick]);

  // 2. Tenant
  const tenantProps: TopbarTenantProps | undefined = React.useMemo(() => {
    if (!tenant) return undefined;
    return "name" in tenant
      ? { tenant: tenant as TopbarTenant }
      : (tenant as TopbarTenantProps);
  }, [tenant]);

  // 3. Search
  const searchProps: TopbarSearchProps = React.useMemo(() => ({
    placeholder: search?.placeholder ?? searchPlaceholder,
    value: search?.value ?? searchValue,
    onChange: search?.onChange ?? onSearchChange,
    onSubmit: search?.onSubmit ?? onSearchSubmit,
    onOpenCommand: search?.onOpenCommand ?? onCommandSearchOpen,
    className: search?.className,
  }), [search, searchPlaceholder, searchValue, onSearchChange, onSearchSubmit, onCommandSearchOpen]);

  // 4. Theme Toggle
  const themeToggleProps: TopbarThemeToggleProps = React.useMemo(() => ({
    isDarkMode: themeToggle?.isDarkMode ?? isDarkMode,
    onToggle: themeToggle?.onToggle ?? themeToggle?.onToggleDarkMode ?? onToggleDarkMode,
    className: themeToggle?.className,
  }), [themeToggle, isDarkMode, onToggleDarkMode]);

  // 5. Notifications
  const notificationProps: TopbarNotificationsProps = React.useMemo(() => {
    return Array.isArray(notifications)
      ? {
          items: notifications,
          hasNotification,
          onNotificationClick,
          onItemClick: onNotificationItemClick,
          onMarkAllRead: onMarkAllNotificationsRead,
        }
      : {
          hasNotification: notifications?.hasNotification ?? hasNotification,
          items: notifications?.items ?? notifications?.notifications,
          onNotificationClick: notifications?.onNotificationClick ?? onNotificationClick,
          onItemClick: notifications?.onItemClick ?? onNotificationItemClick,
          onMarkAllRead: notifications?.onMarkAllRead ?? onMarkAllNotificationsRead,
          className: notifications?.className,
        };
  }, [
    notifications,
    hasNotification,
    onNotificationClick,
    onNotificationItemClick,
    onMarkAllNotificationsRead,
  ]);

  // 6. Mobile Trigger
  const mobileProps: TopbarMobileTriggerProps = React.useMemo(() => ({
    onClick: mobileTrigger?.onClick ?? onToggleSidebarMobile,
    className: mobileTrigger?.className,
  }), [mobileTrigger, onToggleSidebarMobile]);

  return {
    mobileProps,
    breadcrumbProps,
    tenantProps,
    searchProps,
    themeToggleProps,
    notificationProps,
    leftSlot,
    rightSlot,
  };
}

