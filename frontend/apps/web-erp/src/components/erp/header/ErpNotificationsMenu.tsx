"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { CheckCheck, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ErpSolidIcon } from "@/components/erp/shared/ErpSolidIcon";
import { useDismissibleLayer } from "@/components/shared/useDismissibleLayer";
import { NotificationsPopoverList } from "./NotificationsPopoverList";
import { useNotificationsFeed } from "./useNotificationsFeed";

interface ErpNotificationsMenuProps {
  placement?: "header" | "sidebar";
}

export function ErpNotificationsMenu({ placement = "header" }: ErpNotificationsMenuProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [sidebarCoords, setSidebarCoords] = useState<{ left: number; bottom: number } | null>(null);
  const { notifications, unreadCount, loading, mutating, loadNotifications, markRead, markAllRead } =
    useNotificationsFeed();

  const isSidebar = placement === "sidebar";

  const updateSidebarPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelWidth = window.innerWidth >= 640 ? 384 : 320;
    setSidebarCoords({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - panelWidth - 12)),
      bottom: Math.max(12, window.innerHeight - rect.top + 8),
    });
  }, []);

  const closeMenu = useCallback(() => setOpen(false), []);
  useDismissibleLayer(open, [containerRef, popoverRef], closeMenu);

  useEffect(() => {
    if (!open || !isSidebar) return;
    updateSidebarPosition();
    window.addEventListener("resize", updateSidebarPosition);
    return () => {
      window.removeEventListener("resize", updateSidebarPosition);
    };
  }, [open, isSidebar, updateSidebarPosition]);

  function handleToggle() {
    const nextOpen = !open;
    if (nextOpen && isSidebar) updateSidebarPosition();
    setOpen(nextOpen);
    if (nextOpen) void loadNotifications(false);
  }

  async function handleItemClick(item: TenantNotificationDto) {
    await markRead(item);
    if (item.action_url) {
      setOpen(false);
      router.push(item.action_url);
    }
  }

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);
  const popoverPanel = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Notification Center"
      style={isSidebar && sidebarCoords ? { left: sidebarCoords.left, bottom: sidebarCoords.bottom } : undefined}
      className={`${
        isSidebar ? "fixed" : "absolute right-0 top-10"
      } z-50 w-80 overflow-hidden rounded-[18px] border border-line-strong bg-[var(--glass-strong)] shadow-[var(--shadow-dock)] backdrop-blur-xl sm:w-96`}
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
              onClick={() => void markAllRead()}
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
      <NotificationsPopoverList
        notifications={notifications}
        loading={loading}
        onSelectItem={(item) => void handleItemClick(item)}
      />
    </div>
  ) : null;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        title="Notifications"
        className={`relative inline-flex size-8 items-center justify-center rounded-xl transition ${
          isSidebar
            ? "text-ink/80 hover:bg-surface hover:text-ink"
            : "border border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
        }`}
      >
        <ErpSolidIcon name="bell" solid className={isSidebar ? "size-4" : "size-3.5"} />
        {unreadCount > 0 ? (
          <span
            className={`pointer-events-none absolute -top-1 -right-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--erp-lime)] px-1 font-sans text-[10px] font-bold leading-none text-[var(--erp-lime-ink)] shadow-xs ring-2 ${
              isSidebar ? "ring-[var(--sidebar-bg)]" : "ring-surface"
            }`}
          >
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {isSidebar && popoverPanel && typeof document !== "undefined"
        ? createPortal(popoverPanel, document.body)
        : popoverPanel}
    </div>
  );
}
