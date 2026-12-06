"use client";

import type { ReactNode } from "react";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "../../shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "../../shared/ui/ErpStatusBox";

export interface ErpMetricStripItem {
  id: string;
  label: string;
  value: ReactNode;
  sublabel?: string;
  valueClassName?: string;
}

/**
 * Compact 2- or 3-column stat tile strip reused across operational bento cards.
 */
export function ErpMetricStrip({
  items,
  columns = 3,
  bordered = true,
}: {
  items: readonly ErpMetricStripItem[];
  columns?: 2 | 3;
  bordered?: boolean;
}) {
  const gridClass = columns === 2 ? "grid-cols-2" : "grid-cols-3";
  return (
    <div className={`grid ${gridClass} gap-2`}>
      {items.map((item) => (
        <div
          key={item.id}
          className={`rounded-[12px] ${bordered ? "border border-line " : ""}bg-surface-2/40 px-2.5 py-2 text-center`}
        >
          <p
            className={`font-mono text-[15px] font-semibold tabular-nums text-ink ${item.valueClassName ?? ""}`}
          >
            {item.value}
          </p>
          <p className="truncate text-[10.5px] text-muted">{item.label}</p>
          {item.sublabel ? (
            <p className="truncate font-mono text-[10px] tabular-nums text-muted/80">
              {item.sublabel}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export interface ErpQueueRowProps {
  dotColorVar: string;
  primary: string;
  secondary?: string | null;
  value?: string | null;
  valueClassName?: string;
  statusLabel?: string | null;
  statusTone?: ErpStatusBadgeTone;
  href?: string;
  actionLabel?: string;
  primaryMono?: boolean;
}

/**
 * Standardized compact queue item row shared across operational & branch bento widgets.
 */
export function ErpQueueRow({
  dotColorVar,
  primary,
  secondary,
  value,
  valueClassName,
  statusLabel,
  statusTone = "neutral",
  href,
  actionLabel = "View",
  primaryMono = true,
}: ErpQueueRowProps) {
  return (
    <div className="flex items-center justify-between gap-2.5 rounded-[12px] border border-line bg-surface-2/35 px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ErpLegendDot color={dotColorVar} />
        <div className="min-w-0 flex-1">
          <p
            className={`truncate ${
              primaryMono ? "font-mono text-[12px]" : "text-[12.5px]"
            } font-medium text-ink`}
          >
            {primary}
          </p>
          {secondary ? <p className="truncate text-[11px] text-muted">{secondary}</p> : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {value ? (
          <span
            className={`font-mono text-[11.5px] font-medium tabular-nums text-ink ${valueClassName ?? ""}`}
          >
            {value}
          </span>
        ) : null}
        {statusLabel ? (
          <ErpStatusBadge tone={statusTone} className="px-2">
            {statusLabel}
          </ErpStatusBadge>
        ) : null}
        {href ? (
          <ErpLinkButton
            href={href}
            variant="surface"
            size="xs"
            rounded="full"
            className="bg-surface"
          >
            {actionLabel}
          </ErpLinkButton>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Standardized empty state for operational queue widgets.
 */
export function ErpQueueEmpty({ message }: { message: string }) {
  return (
    <ErpStatusBox
      variant="dashed"
      message={message}
      className="rounded-[14px] border-solid bg-surface-2/35 px-3.5 font-mono text-[11.5px]"
    />
  );
}
