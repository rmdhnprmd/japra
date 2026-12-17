"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { getErpEchoHandle, useErpRealtimeState } from "@/lib/realtime/erpEchoClient";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/workspace/workspaceClient";

const FALLBACK_POLL_INTERVAL_MS = 45_000;

interface BroadcastNotificationPayload {
  id?: string;
  category?: string;
  severity?: string;
  scope?: string;
  title?: string;
  action_url?: string | null;
  created_at?: string;
}

export function useNotificationsFeed() {
  const { context } = useWorkspaceContext();
  const tenantId = context?.tenant?.id ?? context?.user.tenant_id ?? null;
  const userId = context?.user.id ?? null;
  const realtimeState = useErpRealtimeState();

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

  // Real-time WebSocket subscription (Laravel Reverb + Echo)
  useEffect(() => {
    if (!tenantId || !userId) return;
    const handle = getErpEchoHandle();
    if (!handle) return;

    const channelName = `tenant.${tenantId}.user.${userId}`;
    const channel = handle.echo.private(channelName);

    const onNotificationCreated = (payload: BroadcastNotificationPayload) => {
      if (payload?.id) {
        const incoming: TenantNotificationDto = {
          id: payload.id,
          branch_id: null,
          category: payload.category ?? "SYSTEM",
          severity: (payload.severity as TenantNotificationDto["severity"]) ?? "INFO",
          title: payload.title ?? "New notification",
          body: "",
          action_url: payload.action_url ?? null,
          target_type: null,
          target_id: null,
          metadata: payload.scope ? { scope: payload.scope } : {},
          read_at: null,
          created_at: payload.created_at ?? new Date().toISOString(),
        };

        setNotifications((prev) => {
          if (prev.some((n) => n.id === incoming.id)) return prev;
          return [incoming, ...prev].slice(0, 20);
        });
        setUnreadCount((count) => count + 1);
      }

      void reload();
    };

    channel.listen("Notifications.TenantNotificationCreatedEvent", onNotificationCreated);

    return () => {
      channel.stopListening("Notifications.TenantNotificationCreatedEvent", onNotificationCreated);
      handle.echo.leave(channelName);
    };
  }, [tenantId, userId, reload]);

  // Safe fallback polling ONLY when WebSocket is not connected
  useEffect(() => {
    if (realtimeState === "connected") {
      return;
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, FALLBACK_POLL_INTERVAL_MS);

    function handleReconnectSignal() {
      void reload();
    }

    window.addEventListener("focus", handleReconnectSignal);
    window.addEventListener("online", handleReconnectSignal);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleReconnectSignal);
      window.removeEventListener("online", handleReconnectSignal);
    };
  }, [realtimeState, reload]);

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
    realtimeState,
    loadNotifications,
    markRead,
    markAllRead,
  };
}
