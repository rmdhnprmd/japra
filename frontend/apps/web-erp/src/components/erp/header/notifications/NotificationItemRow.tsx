"use client";

import type { TenantNotificationDto } from "@japra/api-contract";
import {
  CheckCircle,
  type Icon,
  Info,
  ShieldWarning,
  Warning,
} from "@phosphor-icons/react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import {
  formatRelativeNotificationTime,
  type NotificationSeverityTone,
  resolveNotificationScopeLabel,
  resolveNotificationSeverityTone,
} from "./notificationFormatting";

interface NotificationItemRowProps {
  item: TenantNotificationDto;
  onSelect: (item: TenantNotificationDto) => void;
}

const SEVERITY_ICON: Record<NotificationSeverityTone, Icon> = {
  success: CheckCircle,
  warning: Warning,
  danger: ShieldWarning,
  info: Info,
};

function resolveIconWellClasses(tone: NotificationSeverityTone, isUnread: boolean): string {
  switch (tone) {
    case "success":
      return "bg-tint-mint text-[var(--tint-ink-mint)]";
    case "warning":
      return "bg-tint-peach text-[var(--tint-ink-peach)]";
    case "danger":
      return "bg-danger-soft text-danger-ink";
    case "info":
      return isUnread ? "bg-accent-soft text-accent" : "bg-surface-2/80 text-muted";
  }
}

export function NotificationItemRow({ item, onSelect }: NotificationItemRowProps) {
  const isUnread = !item.read_at;
  const tone = resolveNotificationSeverityTone(item.severity);
  const scopeLabel = resolveNotificationScopeLabel(item.scope);
  const timeLabel = formatRelativeNotificationTime(item.created_at);
  const SeverityIcon = SEVERITY_ICON[tone];

  return (
    <li>
      <ErpButton
        type="button"
        variant="ghost"
        rounded="xl"
        fullWidth
        onClick={() => onSelect(item)}
        className={cn(
          "items-start justify-start gap-3 px-3 py-2.5 text-left font-normal transition-colors duration-150",
          isUnread
            ? "bg-surface-2/65 text-ink hover:bg-surface-2"
            : "text-muted hover:bg-surface-2/50 hover:text-ink",
        )}
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
            resolveIconWellClasses(tone, isUnread),
          )}
        >
          <SeverityIcon
            weight={isUnread ? "fill" : "regular"}
            className="size-4"
            aria-hidden
          />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <p
                className={cn(
                  "truncate text-[13px] leading-snug",
                  isUnread ? "font-semibold text-ink" : "font-medium text-ink/80",
                )}
              >
                {item.title}
              </p>
              {scopeLabel ? (
                <ErpStatusBadge
                  tone="surface"
                  shape="rounded"
                  mono={false}
                  className="shrink-0 border-line/70 px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.06em] text-muted"
                >
                  {scopeLabel}
                </ErpStatusBadge>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-[10.5px] tabular-nums text-muted/80">
                {timeLabel}
              </span>
              {isUnread ? (
                <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-label="Unread" />
              ) : null}
            </div>
          </div>

          <p className="mt-0.5 line-clamp-2 text-[12px] leading-[1.45] text-muted">
            {item.body}
          </p>
        </div>
      </ErpButton>
    </li>
  );
}
