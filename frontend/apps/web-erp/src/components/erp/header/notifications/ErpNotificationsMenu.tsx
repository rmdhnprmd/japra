"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import type { ScrollFadeState } from "@/components/erp/shared/ui/ErpScrollFadeArea";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { NotificationsPopoverFooter } from "./NotificationsPopoverFooter";
import { NotificationsPopoverHeader } from "./NotificationsPopoverHeader";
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
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [sidebarCoords, setSidebarCoords] = useState<{ left: number; bottom: number } | null>(null);
  const { notifications, unreadCount, loading, mutating, loadNotifications, markRead, markAllRead } =
    useNotificationsFeed();

  const isSidebar = placement === "sidebar";

  const updateSidebarPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelWidth = window.innerWidth >= 640 ? 416 : 340;
    setSidebarCoords({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - panelWidth - 12)),
      bottom: Math.max(12, window.innerHeight - rect.top + 8),
    });
  }, []);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setCanScrollDown(false);
  }, []);

  const handleScrollStateChange = useCallback((state: ScrollFadeState) => {
    setCanScrollDown(state.canScrollDown);
  }, []);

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
    if (!nextOpen) setCanScrollDown(false);
    setOpen(nextOpen);
    if (nextOpen) void loadNotifications(false);
  }

  async function handleItemClick(item: TenantNotificationDto) {
    await markRead(item);
    if (item.action_url) {
      closeMenu();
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
        } w-[340px] overflow-hidden rounded-[22px] border-0 shadow-[var(--erp-command-shadow)] ring-1 ring-line sm:w-[416px]`}
      >
        <NotificationsPopoverHeader
          unreadCount={unreadCount}
          loading={loading}
          mutating={mutating}
          onMarkAllRead={() => void markAllRead()}
          onRefresh={() => void loadNotifications(true)}
        />
        <NotificationsPopoverList
          notifications={notifications}
          loading={loading}
          onSelectItem={(item) => void handleItemClick(item)}
          onScrollStateChange={handleScrollStateChange}
        />
        <NotificationsPopoverFooter
          totalCount={notifications.length}
          canScrollDown={canScrollDown}
        />
      </ErpPopover>
    </div>
  );
}
