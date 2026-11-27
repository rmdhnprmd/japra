"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/workspace/workspaceClient";

const POLL_INTERVAL_MS = 45_000;

function formatRelativeTime(isoDate: string | null): string {
  if (!isoDate) return "";
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });
}

function renderSeverityIcon(severity: string) {
  switch (severity.toUpperCase()) {
    case "SUCCESS":
      return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />;
    case "WARNING":
      return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />;
    case "DANGER":
      return <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />;
    default:
      return <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />;
  }
}

function renderScopeBadge(scope?: string) {
  switch (scope?.toUpperCase()) {
    case "BRANCH":
      return (
        <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-ink">
          Branch
        </span>
      );
    case "ROLE":
      return (
        <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-accent">
          Role
        </span>
      );
    default:
      return null;
  }
}

export function ErpNotificationsMenu() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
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
    void (async () => {
      try {
        const res = await fetchNotifications({ limit: 20 });
        if (!active) return;
        if (res.ok) {
          setNotifications(res.data.notifications);
          setUnreadCount(res.data.unread_count);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications(false);
      }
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

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications(false);
    }
  }

  async function handleItemClick(item: TenantNotificationDto) {
    if (!item.read_at) {
      const res = await markNotificationAsRead(item.id);
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read_at: res.data.read_at } : n)),
        );
        setUnreadCount(res.data.unread_count);
      }
    }

    if (item.action_url) {
      setOpen(false);
      router.push(item.action_url);
    }
  }

  async function handleMarkAllRead() {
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

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        title="Notifications"
        className="relative inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-line-strong hover:text-ink"
      >
        <Bell className="size-3.5" aria-hidden />
        {unreadCount > 0 ? (
          <span className="pointer-events-none absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E7000B] px-1 font-sans text-[10px] font-bold leading-none text-[#FAFAFA]">
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notification Center"
          className="absolute right-0 top-10 z-50 w-80 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xs font-semibold text-ink">Notifications</h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  {unreadCount} new
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-accent transition hover:bg-accent-soft disabled:opacity-50"
                >
                  <CheckCheck className="size-3" aria-hidden />
                  <span>Mark all read</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void loadNotifications(true)}
                title="Refresh notifications"
                aria-label="Refresh notifications"
                className="inline-flex size-7 items-center justify-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink"
              >
                <RefreshCw className={`size-3 ${loading ? "animate-spin" : ""}`} aria-hidden />
              </button>
            </div>
          </div>

          <div className="max-h-96 divide-y divide-line overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted">Loading notifications...</p>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted">
                No notifications yet.
              </p>
            ) : (
              notifications.map((item) => {
                const isUnread = !item.read_at;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-surface-2/70 ${
                      isUnread ? "bg-accent-soft/25" : ""
                    }`}
                  >
                    {renderSeverityIcon(item.severity)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-ink">{item.title}</p>
                          {renderScopeBadge(item.scope)}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted">
                            {formatRelativeTime(item.created_at)}
                          </span>
                          {isUnread ? (
                            <span className="size-1.5 rounded-full bg-accent" aria-label="Unread" />
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted">
                        {item.body}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
