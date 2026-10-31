"use client";

import * as React from "react";
import {
  TopbarNotificationItem,
  TopbarNotificationsProps,
  NotificationFilterTab,
  DEFAULT_NOTIFICATIONS,
} from "./types";

export type UseTopbarNotificationsProps = Pick<
  TopbarNotificationsProps,
  | "hasNotification"
  | "items"
  | "notifications"
  | "onNotificationClick"
  | "onItemClick"
  | "onMarkAllRead"
  | "onSettingsClick"
  | "onViewAllClick"
>;

export function useTopbarNotifications({
  hasNotification,
  items,
  notifications,
  onNotificationClick,
  onItemClick,
  onMarkAllRead,
  onSettingsClick,
  onViewAllClick,
}: UseTopbarNotificationsProps = {}) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [filterTab, setFilterTab] = React.useState<NotificationFilterTab>("all");
  const rawItems = items ?? notifications ?? DEFAULT_NOTIFICATIONS;
  const [readMap, setReadMap] = React.useState<Record<string, boolean>>({});
  const containerRef = React.useRef<HTMLDivElement>(null);

  const activeItems = React.useMemo(() => {
    return rawItems.map((n) => ({
      ...n,
      isRead: readMap[n.id] !== undefined ? readMap[n.id] : n.isRead,
    }));
  }, [rawItems, readMap]);

  const totalCount = activeItems.length;
  const unreadCount = activeItems.filter((n) => !n.isRead).length;
  const urgentCount = activeItems.filter(
    (n) => n.isUrgent || n.type === "alert" || n.type === "warning"
  ).length;

  const filteredItems = React.useMemo(() => {
    switch (filterTab) {
      case "unread":
        return activeItems.filter((n) => !n.isRead);
      case "urgent":
        return activeItems.filter(
          (n) => n.isUrgent || n.type === "alert" || n.type === "warning"
        );
      case "all":
      default:
        return activeItems;
    }
  }, [activeItems, filterTab]);

  const showDot = hasNotification ?? unreadCount > 0;

  // Handle click outside & Escape key to close
  React.useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    onNotificationClick?.();
    setIsOpen((prev) => !prev);
  };

  const handleMarkAllRead = () => {
    setReadMap((prev) => {
      const next = { ...prev };
      rawItems.forEach((n) => {
        next[n.id] = true;
      });
      return next;
    });
    onMarkAllRead?.();
  };

  const handleItemClick = (item: TopbarNotificationItem) => {
    setReadMap((prev) => ({ ...prev, [item.id]: true }));
    onItemClick?.(item);
  };

  const handleActionClick = (e: React.MouseEvent, item: TopbarNotificationItem) => {
    e.stopPropagation();
    item.onAction?.();
    setReadMap((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleSettingsClick = () => {
    onSettingsClick?.();
  };

  const handleViewAllClick = () => {
    onViewAllClick?.();
  };

  return {
    isOpen,
    setIsOpen,
    containerRef,
    activeItems,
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
  };
}
