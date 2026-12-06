"use client";

import type { DocumentSlaDto, DocumentSlaState } from "@japra/api-contract";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  OctagonAlert,
  PauseCircle,
} from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { SLA_STATE_STYLE } from "./slaUtils";
import { useLiveSla } from "./useLiveSla";

interface ErpSlaBadgeProps {
  sla: DocumentSlaDto | null | undefined;
  showDueDate?: boolean;
  className?: string;
}

export function renderSlaStateIcon(state: DocumentSlaState, className = "size-3 shrink-0") {
  switch (state) {
    case "breached":
      return <OctagonAlert className={className} aria-hidden />;
    case "at_risk":
      return <AlertTriangle className={className} aria-hidden />;
    case "paused":
      return <PauseCircle className={className} aria-hidden />;
    case "completed_on_time":
      return <CheckCircle2 className={className} aria-hidden />;
    case "completed_overdue":
      return <AlertTriangle className={className} aria-hidden />;
    case "cancelled":
      return <Ban className={className} aria-hidden />;
    default:
      return <Clock className={className} aria-hidden />;
  }
}

/**
 * Compact live SLA badge for Approvals tables, mobile cards, and headers.
 */
export function ErpSlaBadge({ sla, showDueDate = false, className }: ErpSlaBadgeProps) {
  const snapshot = useLiveSla(sla);
  if (!snapshot) return null;

  const style = SLA_STATE_STYLE[snapshot.state];

  return (
    <span className={cn("inline-flex flex-col items-start gap-0.5", className)}>
      <ErpStatusBadge tone={style.badgeTone} className="inline-flex items-center gap-1 px-2">
        {renderSlaStateIcon(snapshot.state)}
        <span>{snapshot.compactLabel}</span>
      </ErpStatusBadge>
      {showDueDate && snapshot.dueLabel ? (
        <span className="font-mono text-[10.5px] text-muted">Due: {snapshot.dueLabel}</span>
      ) : null}
    </span>
  );
}
