"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";

interface NotificationsPopoverListProps {
  notifications: TenantNotificationDto[];
  loading: boolean;
  onSelectItem: (item: TenantNotificationDto) => void;
}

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
        <ErpStatusBadge tone="surface" shape="rounded" className="shrink-0 px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
          Branch
        </ErpStatusBadge>
      );
    case "ROLE":
      return (
        <ErpStatusBadge tone="lavender" shape="rounded" className="shrink-0 px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
          Role
        </ErpStatusBadge>
      );
    default:
      return null;
  }
}

export function NotificationsPopoverList({
  notifications,
  loading,
  onSelectItem,
}: NotificationsPopoverListProps) {
  return (
    <div className="max-h-96 divide-y divide-line overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {loading && notifications.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-muted">Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-muted">No notifications yet.</p>
      ) : (
        notifications.map((item) => {
          const isUnread = !item.read_at;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem(item)}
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
  );
}
