"use client";

import { Checks } from "@phosphor-icons/react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

interface NotificationsPopoverHeaderProps {
  unreadCount: number;
  loading: boolean;
  mutating: boolean;
  onMarkAllRead: () => void;
  onRefresh: () => void;
}

export function NotificationsPopoverHeader({
  unreadCount,
  loading,
  mutating,
  onMarkAllRead,
  onRefresh,
}: NotificationsPopoverHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-ink">
          Notifications
        </h2>
        {unreadCount > 0 ? (
          <ErpStatusBadge
            tone="surface"
            mono={false}
            className="gap-1.5 border-line/80 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-muted"
          >
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            {unreadCount} new
          </ErpStatusBadge>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        {unreadCount > 0 ? (
          <ErpButton
            type="button"
            variant="ghost"
            size="xs"
            rounded="lg"
            disabled={mutating}
            onClick={onMarkAllRead}
            className="gap-1.5 px-2 py-1 text-[11.5px] font-medium text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            <Checks weight="regular" className="size-3.5" aria-hidden />
            <span>Mark all read</span>
          </ErpButton>
        ) : null}

        <ErpButton
          type="button"
          variant="ghost"
          size="xs"
          rounded="lg"
          onClick={onRefresh}
          title="Refresh notifications"
          aria-label="Refresh notifications"
          className="size-7 p-0 text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ErpSolidIcon
            name="sync"
            solid={false}
            className={cn("size-3.5", loading && "animate-spin")}
          />
        </ErpButton>
      </div>
    </div>
  );
}
