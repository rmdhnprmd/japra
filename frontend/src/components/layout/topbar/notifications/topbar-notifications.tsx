"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TopbarNotificationsProps } from "./types";
import { TopbarNotificationsTrigger } from "./topbar-notifications-trigger";
import { TopbarNotificationsHeader } from "./topbar-notifications-header";
import { TopbarNotificationsTabs } from "./topbar-notifications-tabs";
import { TopbarNotificationsList } from "./topbar-notifications-list";
import { TopbarNotificationsFooter } from "./topbar-notifications-footer";
import { useTopbarNotifications } from "./use-topbar-notifications";

export function TopbarNotifications({
  hasNotification,
  items,
  notifications,
  onNotificationClick,
  onItemClick,
  onMarkAllRead,
  onSettingsClick,
  onViewAllClick,
  className,
}: TopbarNotificationsProps) {
  const {
    isOpen,
    containerRef,
    filteredItems,
    filterTab,
    setFilterTab,
    totalCount,
    unreadCount,
    urgentCount,
    showDot,
    handleToggle,
    handleMarkAllRead,
    handleItemClick,
    handleActionClick,
    handleSettingsClick,
    handleViewAllClick,
  } = useTopbarNotifications({
    hasNotification,
    items,
    notifications,
    onNotificationClick,
    onItemClick,
    onMarkAllRead,
    onSettingsClick,
    onViewAllClick,
  });

  // Ease in / ease out motion mount-state management
  const [prevIsOpen, setPrevIsOpen] = React.useState(isOpen);
  const [isRendered, setIsRendered] = React.useState(isOpen);
  const [isVisible, setIsVisible] = React.useState(isOpen);

  // Synchronize state during render (React 19 recommended pattern)
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setIsRendered(true);
    } else {
      setIsVisible(false);
    }
  }

  React.useEffect(() => {
    if (isOpen) {
      const frame = requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => cancelAnimationFrame(frame);
    } else {
      const timer = setTimeout(() => {
        setIsRendered(false);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  return (
    <div ref={containerRef} className={cn("relative shrink-0", className)}>
      <TopbarNotificationsTrigger
        isOpen={isOpen}
        unreadCount={unreadCount}
        showDot={showDot}
        onClick={handleToggle}
      />

      {isRendered && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            "fixed inset-x-2.5 top-[58px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 z-50",
            "w-auto sm:w-[384px] max-w-[calc(100vw-20px)] sm:max-w-[384px]",
            "max-h-[calc(100dvh-74px)] sm:max-h-none",
            "flex flex-col gap-0 justify-start items-start",
            "bg-[#FFFFFF] dark:bg-[#0A0A0A] outline outline-1 outline-[#E5E5E5] dark:outline-[#262626] -outline-offset-[0.5px] rounded-[14px] sm:rounded-[12px] overflow-hidden",
            "shadow-2xl shadow-black/10 dark:shadow-black/40",
            "transition-all duration-150 transform-gpu",
            isVisible
              ? "opacity-100 translate-y-0 ease-out pointer-events-auto"
              : "opacity-0 -translate-y-1.5 ease-in pointer-events-none"
          )}
        >
          {/* Header */}
          <TopbarNotificationsHeader
            unreadCount={unreadCount}
            onMarkAllRead={handleMarkAllRead}
          />

          {/* Filter Tabs */}
          <TopbarNotificationsTabs
            activeTab={filterTab}
            onTabChange={setFilterTab}
            totalCount={totalCount}
            unreadCount={unreadCount}
            urgentCount={urgentCount}
          />

          {/* Notification List */}
          <TopbarNotificationsList
            key={filterTab}
            items={filteredItems}
            onItemClick={handleItemClick}
            onActionClick={handleActionClick}
            className="flex-1 min-h-0"
            emptyMessage={
              filterTab === "unread"
                ? "No unread notifications"
                : filterTab === "urgent"
                ? "No urgent alerts"
                : "No notifications found"
            }
          />

          {/* Footer */}
          <TopbarNotificationsFooter
            onSettingsClick={handleSettingsClick}
            onViewAllClick={handleViewAllClick}
          />
        </div>
      )}
    </div>
  );
}
