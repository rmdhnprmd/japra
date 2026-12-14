"use client";

import type { DocumentTraceReminderDto, DocumentTraceStepDto } from "@japra/api-contract";
import { ArrowRight, CalendarClock } from "lucide-react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { DocumentReminderAction } from "../DocumentReminderAction";
import type { ParsedTraceMetric } from "./documentTraceConfig";

/**
 * Quiet inline metric readout for a Document Trace stage (e.g. "2 items · Rp 338.550").
 * Uses tabular numerals without oversized hero-metric kickers.
 */
export function DocumentTraceMetricInline({
  metric,
  className,
}: {
  metric: ParsedTraceMetric;
  className?: string;
}) {
  if (metric.kind === "text") {
    return (
      <span
        className={cn(
          "font-mono text-xs font-medium tracking-tight tabular-nums text-ink",
          className,
        )}
      >
        {metric.value}
      </span>
    );
  }

  return (
    <div className={cn("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      {metric.prefix ? (
        <>
          <span className="text-xs text-muted">{metric.prefix}</span>
          <span aria-hidden className="text-muted/50">
            ·
          </span>
        </>
      ) : null}
      <span className="inline-flex items-baseline gap-1 font-mono tabular-nums">
        <span className="text-xs font-medium text-muted">{metric.currency}</span>
        <span className="text-sm font-semibold tracking-tight text-ink sm:text-[15px]">
          {metric.amount}
        </span>
      </span>
    </div>
  );
}

/**
 * Compact inline provenance readout showing stage actor and formatted timestamp.
 */
export function DocumentTraceProvenance({
  actorName,
  actorAvatarDataUrl,
  timestamp,
  className,
}: {
  actorName: string | null | undefined;
  actorAvatarDataUrl?: string | null;
  timestamp: string | null | undefined;
  className?: string;
}) {
  if (!actorName && !timestamp) return null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted",
        className,
      )}
    >
      {actorName ? (
        <span className="inline-flex items-center gap-1.5">
          <ErpUserAvatar src={actorAvatarDataUrl} name={actorName} size="xs" />
          <span className="text-ink/85">{actorName}</span>
        </span>
      ) : null}

      {actorName && timestamp ? (
        <span aria-hidden className="text-muted/50">
          ·
        </span>
      ) : null}

      {timestamp ? (
        <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] tabular-nums">
          <CalendarClock className="size-3.5 shrink-0 text-muted/80" aria-hidden />
          <span>{formatDateTimeId(timestamp)}</span>
        </span>
      ) : null}
    </div>
  );
}

/**
 * Unified stage action cluster aligned with ErpSlaApprovalLink height and weight.
 */
export function DocumentTraceActions({
  secondaryAction,
  nextAction,
  activeReminder,
  onReminded,
  className,
}: {
  secondaryAction: { label: string; href: string } | null;
  nextAction: DocumentTraceStepDto["next_action"];
  activeReminder: DocumentTraceReminderDto | null;
  onReminded: (updated: DocumentTraceReminderDto) => void;
  className?: string;
}) {
  if (!secondaryAction && !nextAction?.href && !activeReminder) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {secondaryAction ? (
        <ErpLinkButton
          href={secondaryAction.href}
          variant="secondary"
          size="sm"
          rounded="lg"
          className="h-8 px-3 text-xs font-medium"
        >
          <span>{secondaryAction.label}</span>
        </ErpLinkButton>
      ) : null}

      {nextAction?.href ? (
        <ErpLinkButton
          href={nextAction.href}
          variant="cta"
          size="sm"
          rounded="lg"
          className="h-8 gap-1.5 px-3 text-xs font-medium"
        >
          <span>{nextAction.label}</span>
          <ArrowRight className="size-3.5" aria-hidden />
        </ErpLinkButton>
      ) : null}

      {activeReminder ? (
        <DocumentReminderAction reminder={activeReminder} onReminded={onReminded} />
      ) : null}
    </div>
  );
}
