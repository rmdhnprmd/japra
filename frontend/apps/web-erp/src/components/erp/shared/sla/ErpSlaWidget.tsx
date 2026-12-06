"use client";

import type { DocumentSlaDto } from "@japra/api-contract";
import { cn } from "@/lib/utils";
import {
  ErpSlaApprovalLink,
  ErpSlaDueMeta,
  ErpSlaHeadline,
  ErpSlaProgressRail,
  ErpSlaStatusLabel,
} from "./ErpSlaParts";
import { type LiveSlaSnapshot, SLA_STATE_STYLE, type SlaStateStyle } from "./slaUtils";
import { useLiveSla } from "./useLiveSla";

export type ErpSlaWidgetVariant = "default" | "sheet" | "compact";

interface ErpSlaWidgetProps {
  sla: DocumentSlaDto | null | undefined;
  hideApprovalLink?: boolean;
  variant?: ErpSlaWidgetVariant;
  className?: string;
}

/**
 * Contextual, reusable Approval SLA tracker for ERP detail pages and approval drawers.
 * - `sheet`: unboxed architectural strip with hairline divider for Quiet Luxury detail sheets.
 * - `default`: clean single-border surface for card-based detail workspaces.
 * - `compact`: dense layout tailored for narrow drawers.
 */
export function ErpSlaWidget({
  sla,
  hideApprovalLink = false,
  variant = "default",
  className,
}: ErpSlaWidgetProps) {
  const snapshot = useLiveSla(sla);
  if (!sla || !snapshot) return null;

  const style = SLA_STATE_STYLE[snapshot.state];
  const showApprovalLink = !hideApprovalLink && Boolean(sla.approval_href);

  if (!snapshot.isActive) {
    return (
      <ErpSlaTerminalStrip
        sla={sla}
        snapshot={snapshot}
        style={style}
        variant={variant}
        showApprovalLink={showApprovalLink}
        className={className}
      />
    );
  }

  return (
    <ErpSlaActiveBanner
      sla={sla}
      snapshot={snapshot}
      style={style}
      variant={variant}
      showApprovalLink={showApprovalLink}
      className={className}
    />
  );
}

interface ErpSlaSubViewProps {
  sla: DocumentSlaDto;
  snapshot: LiveSlaSnapshot;
  style: SlaStateStyle;
  variant: ErpSlaWidgetVariant;
  showApprovalLink: boolean;
  className?: string;
}

function resolveContainerClass(
  variant: ErpSlaWidgetVariant,
  style: SlaStateStyle,
  isTerminal = false,
): string {
  if (variant === "sheet") {
    return isTerminal
      ? "border-b border-line/80 pb-3.5"
      : "border-b border-line/80 pb-4";
  }

  if (variant === "compact") {
    return cn("rounded-xl border px-3.5 py-3", style.surfaceClass);
  }

  return cn(
    "rounded-2xl border transition-colors",
    isTerminal ? "px-4 py-3 sm:px-5" : "px-5 py-4",
    style.surfaceClass,
  );
}

function ErpSlaTerminalStrip({
  sla,
  snapshot,
  style,
  variant,
  showApprovalLink,
  className,
}: ErpSlaSubViewProps) {
  return (
    <section
      aria-label="Approval SLA summary"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
        resolveContainerClass(variant, style, true),
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <ErpSlaStatusLabel state={snapshot.state} style={style} />
        <span aria-hidden className="h-3 w-px bg-line-strong/80" />
        <span className="font-medium text-ink">{snapshot.headline}</span>
        {snapshot.decidedLabel ? (
          <span className="font-mono text-[11.5px] tabular-nums text-muted">
            {snapshot.decidedLabel}
          </span>
        ) : null}
      </div>

      {showApprovalLink && sla.approval_href ? (
        <ErpSlaApprovalLink href={sla.approval_href} compact label="Approval" />
      ) : null}
    </section>
  );
}

function ErpSlaActiveBanner({
  sla,
  snapshot,
  style,
  variant,
  showApprovalLink,
  className,
}: ErpSlaSubViewProps) {
  const isCompact = variant === "compact";

  return (
    <section
      aria-label="Approval SLA tracker"
      className={cn(resolveContainerClass(variant, style, false), className)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        {/* Left: Status metadata + focal countdown */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <ErpSlaStatusLabel state={snapshot.state} style={style} />
            <span aria-hidden className="h-3 w-px bg-line-strong/80" />
            <span className="text-xs text-muted">
              Tier {sla.tier_level} · {sla.approver_label}
            </span>
          </div>

          <ErpSlaHeadline snapshot={snapshot} style={style} compact={isCompact} />
        </div>

        {/* Right: Deadline readout + quiet approval action */}
        {(snapshot.dueLabel || (showApprovalLink && sla.approval_href)) ? (
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-4 gap-y-2",
              isCompact ? "justify-between" : "sm:shrink-0 sm:justify-end",
            )}
          >
            {snapshot.dueLabel ? (
              <ErpSlaDueMeta dueLabel={snapshot.dueLabel} compact={isCompact} />
            ) : null}

            {snapshot.dueLabel && showApprovalLink && sla.approval_href && !isCompact ? (
              <span aria-hidden className="hidden h-5 w-px bg-line sm:block" />
            ) : null}

            {showApprovalLink && sla.approval_href ? (
              <ErpSlaApprovalLink
                href={sla.approval_href}
                breached={snapshot.state === "breached"}
                compact={isCompact}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Hairline progress rail */}
      {sla.sla_due_at ? (
        <ErpSlaProgressRail
          elapsedPercent={snapshot.elapsedPercent}
          barClass={style.barClass}
          className={isCompact ? "mt-2.5" : "mt-3.5"}
        />
      ) : null}
    </section>
  );
}
