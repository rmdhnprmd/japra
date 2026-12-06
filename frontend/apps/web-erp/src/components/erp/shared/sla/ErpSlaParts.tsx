"use client";

import type { DocumentSlaState } from "@japra/api-contract";
import { ArrowUpRight } from "lucide-react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { renderSlaStateIcon } from "./ErpSlaBadge";
import type { LiveSlaSnapshot, SlaStateStyle } from "./slaUtils";

/**
 * Restrained inline SLA status indicator: crisp stroke icon + semantic label,
 * without oversized icon tiles or competing pill fills.
 */
export function ErpSlaStatusLabel({
  state,
  style,
  className,
}: {
  state: DocumentSlaState;
  style: SlaStateStyle;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium leading-none",
        style.statusTextClass,
        className,
      )}
    >
      {renderSlaStateIcon(state, "size-3.5 shrink-0")}
      <span>{style.badgeLabel}</span>
    </span>
  );
}

/**
 * Editorial countdown headline: gives the tabular duration focal weight
 * while keeping explanatory copy calm and secondary.
 */
export function ErpSlaHeadline({
  snapshot,
  style,
  compact = false,
}: {
  snapshot: LiveSlaSnapshot;
  style: SlaStateStyle;
  compact?: boolean;
}) {
  if (!snapshot.metricValue) {
    return (
      <p
        className={cn(
          "font-medium leading-snug",
          compact ? "text-xs" : "text-sm",
          style.metricClass,
        )}
      >
        {snapshot.headline}
      </p>
    );
  }

  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-snug">
      <span
        className={cn(
          "font-mono font-semibold tracking-tight tabular-nums",
          compact ? "text-sm" : "text-base sm:text-[17px]",
          style.metricClass,
        )}
      >
        {snapshot.metricValue}
      </span>
      <span
        className={cn(
          "font-normal",
          compact ? "text-xs" : "text-[13px]",
          snapshot.isOverdue ? "text-danger/80" : "text-muted",
        )}
      >
        {snapshot.metricContext}
      </span>
    </p>
  );
}

/**
 * Subtle inline SLA deadline readout without uppercase kicker clutter.
 */
export function ErpSlaDueMeta({
  dueLabel,
  compact = false,
}: {
  dueLabel: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline gap-2",
        compact ? "text-[11.5px]" : "text-xs",
      )}
    >
      <span className="text-muted">Due</span>
      <span className="font-mono font-medium tabular-nums text-ink">{dueLabel}</span>
    </div>
  );
}

/**
 * Razor-thin GPU-scaled SLA progress hairline matching ErpDocumentTraceWidget.
 */
export function ErpSlaProgressRail({
  elapsedPercent,
  barClass,
  className,
}: {
  elapsedPercent: number;
  barClass: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(elapsedPercent)));

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        role="progressbar"
        aria-label="SLA elapsed time"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="h-[2px] flex-1 overflow-hidden rounded-full bg-line"
      >
        <div
          className={cn(
            "h-full w-full origin-left rounded-full transition-transform duration-300 will-change-transform",
            barClass,
          )}
          style={{ transform: `scaleX(${clamped / 100})` }}
        />
      </div>
      <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
        {clamped}% elapsed
      </span>
    </div>
  );
}

/**
 * Consistent quiet action link to open the associated approval item.
 */
export function ErpSlaApprovalLink({
  href,
  breached = false,
  compact = false,
  label = "Open Approval",
}: {
  href: string;
  breached?: boolean;
  compact?: boolean;
  label?: string;
}) {
  return (
    <ErpLinkButton
      href={href}
      variant={breached ? "cta" : compact ? "ghost" : "secondary"}
      size="sm"
      rounded="lg"
      className={cn(
        "shrink-0 gap-1.5",
        compact ? "h-7 px-2 text-[11px]" : "h-8 px-3 text-xs font-medium",
      )}
    >
      <span>{label}</span>
      <ArrowUpRight className={compact ? "size-3" : "size-3.5"} aria-hidden />
    </ErpLinkButton>
  );
}
