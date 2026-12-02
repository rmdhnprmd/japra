"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { CheckCheck, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { NotificationsPopoverList } from "./NotificationsPopoverList";
import { useNotificationsFeed } from "./useNotificationsFeed";

interface ErpNotificationsMenuProps {
  placement?: "header" | "sidebar";
}

export function ErpNotificationsMenu({ placement = "header" }: ErpNotificationsMenuProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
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

  return (
    <div ref={containerRef} className="relative">
      <ErpButton
        ref={triggerRef}
        variant={isSidebar ? "ghost" : "secondary"}
        rounded="xl"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        title="Notifications"
        className={`relative size-8 p-0 ${
          isSidebar
            ? "text-ink/80 hover:bg-surface hover:text-ink"
            : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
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
      </ErpButton>

      <ErpPopover
        open={open}
        onClose={closeMenu}
        dismissRefs={containerRef}
        portal={isSidebar}
        ariaLabel="Notification Center"
        style={isSidebar && sidebarCoords ? { left: sidebarCoords.left, bottom: sidebarCoords.bottom } : undefined}
        className={`${
          isSidebar ? "" : "right-0 top-10"
        } w-80 overflow-hidden rounded-[18px] sm:w-96`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xs font-semibold text-ink">Notifications</h2>
            {unreadCount > 0 ? (
              <ErpStatusBadge tone="lavender" className="bg-accent-soft px-2 text-accent">
                {unreadCount} new
              </ErpStatusBadge>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 ? (
              <ErpButton
                variant="ghost"
                size="xs"
                disabled={mutating}
                onClick={() => void markAllRead()}
                className="gap-1 rounded-md px-2 py-1 font-medium text-accent hover:bg-accent-soft hover:text-accent disabled:opacity-50"
              >
                <CheckCheck className="size-3" aria-hidden />
                <span>Mark all read</span>
              </ErpButton>
            ) : null}
            <ErpButton
              variant="ghost"
              size="xs"
              onClick={() => void loadNotifications(true)}
              title="Refresh notifications"
              aria-label="Refresh notifications"
              className="size-7 rounded-md p-0"
            >
              <RefreshCw className={`size-3 ${loading ? "animate-spin" : ""}`} aria-hidden />
            </ErpButton>
          </div>
        </div>
        <NotificationsPopoverList
          notifications={notifications}
          loading={loading}
          onSelectItem={(item) => void handleItemClick(item)}
        />
      </ErpPopover>
    </div>
  );
}
