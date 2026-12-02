"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/workspace/workspaceClient";

const POLL_INTERVAL_MS = 45_000;

export function useNotificationsFeed() {
  const [notifications, setNotifications] = useState<TenantNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [mutating, setMutating] = useState(false);

  const fetchFeed = useCallback(async (isCurrent: () => boolean) => {
    const res = await fetchNotifications({ limit: 20 });
    if (isCurrent() && res.ok) {
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unread_count);
    }
  }, []);

  const { loading: initialLoading, reload } = useErpAsyncLoad(fetchFeed);

  const loadNotifications = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        await reload();
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [reload],
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, POLL_INTERVAL_MS);

    function handleFocus() {
      void reload();
    }

    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [reload]);

  async function markRead(item: TenantNotificationDto) {
    if (item.read_at) return;
    const res = await markNotificationAsRead(item.id);
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read_at: res.data.read_at } : n)),
      );
      setUnreadCount(res.data.unread_count);
    }
  }

  async function markAllRead() {
    if (mutating || unreadCount === 0) return;
    setMutating(true);
    try {
      const res = await markAllNotificationsAsRead();
      if (res.ok) {
        const nowIso = new Date().toISOString();
        setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })));
        setUnreadCount(0);
      }
    } finally {
      setMutating(false);
    }
  }

  return {
    notifications,
    unreadCount,
    loading: initialLoading || refreshing,
    mutating,
    loadNotifications,
    markRead,
    markAllRead,
  };
}
