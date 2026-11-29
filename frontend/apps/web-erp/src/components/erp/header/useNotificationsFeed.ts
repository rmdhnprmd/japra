"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/workspace/workspaceClient";

const POLL_INTERVAL_MS = 45_000;

export function useNotificationsFeed() {
  const [notifications, setNotifications] = useState<TenantNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);

  const loadNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetchNotifications({ limit: 20 });
      if (res.ok) {
        setNotifications(res.data.notifications);
        setUnreadCount(res.data.unread_count);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchNotifications({ limit: 20 })
      .then((res) => {
        if (active && res.ok) {
          setNotifications(res.data.notifications);
          setUnreadCount(res.data.unread_count);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications(false);
    }, POLL_INTERVAL_MS);

    function handleFocus() {
      void loadNotifications(false);
    }

    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadNotifications]);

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

  return { notifications, unreadCount, loading, mutating, loadNotifications, markRead, markAllRead };
}
