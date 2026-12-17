"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import {
  ErpScrollFadeArea,
  type ScrollFadeState,
} from "@/components/erp/shared/ui/ErpScrollFadeArea";
import { ErpSkeleton } from "@/components/erp/shared/ui/ErpSkeleton";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { NotificationItemRow } from "./NotificationItemRow";

interface NotificationsPopoverListProps {
  notifications: TenantNotificationDto[];
  loading: boolean;
  onSelectItem: (item: TenantNotificationDto) => void;
  onScrollStateChange?: (state: ScrollFadeState) => void;
}

const SKELETON_ROWS = [0, 1, 2];

function NotificationsLoadingSkeleton() {
  return (
    <div className="space-y-1 p-2.5" aria-busy="true" aria-label="Loading notifications">
      {SKELETON_ROWS.map((row) => (
        <div key={row} className="flex items-start gap-3 rounded-xl px-3 py-2.5">
          <ErpSkeleton className="size-8 shrink-0 rounded-[10px]" />
          <div className="min-w-0 flex-1 space-y-2 pt-0.5">
            <ErpSkeleton className="h-3.5 w-3/4" />
            <ErpSkeleton className="h-3 w-full bg-surface-2/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

function NotificationsEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted">
        <ErpSolidIcon name="bell" solid={false} className="size-5" />
      </div>
      <p className="mt-3 text-[13.5px] font-medium text-ink">All caught up</p>
      <p className="mt-1 text-xs text-muted">
        New approvals and workspace updates will appear here.
      </p>
    </div>
  );
}

export function NotificationsPopoverList({
  notifications,
  loading,
  onSelectItem,
  onScrollStateChange,
}: NotificationsPopoverListProps) {
  if (loading && notifications.length === 0) {
    return <NotificationsLoadingSkeleton />;
  }

  if (notifications.length === 0) {
    return <NotificationsEmptyState />;
  }

  return (
    <ErpScrollFadeArea
      viewportClassName="max-h-[380px] overscroll-contain p-2"
      topFadeHeightClassName="h-5"
      bottomFadeHeightClassName="h-12"
      onScrollStateChange={onScrollStateChange}
      ariaLabel="Notifications list"
    >
      <ul className="space-y-0.5">
        {notifications.map((item) => (
          <NotificationItemRow key={item.id} item={item} onSelect={onSelectItem} />
        ))}
      </ul>
    </ErpScrollFadeArea>
  );
}
