"use client";

import type { ApprovalTimelineEntryDto } from "@japra/api-contract";
import { Clock, ShieldCheck } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

export interface ErpDocumentAuditEntry {
  label: string;
  actor: string;
  timestamp?: string | null;
  statusHint?: string | null;
}

interface ErpDocumentAuditCardProps {
  title?: string;
  entries?: ReadonlyArray<ErpDocumentAuditEntry>;
  timeline?: ReadonlyArray<ApprovalTimelineEntryDto> | null;
  timelineLabel?: string;
}

export function resolveAuditActionTone(action: string): ErpStatusBadgeTone {
  const a = action.toUpperCase();
  if (a.includes("APPROVE") || a.includes("VERIFY")) return "mint";
  if (a.includes("REJECT") || a.includes("CANCEL")) return "danger";
  if (a.includes("ESCALAT") || a.includes("REQUEST_CHANGES")) return "warning";
  if (a.includes("SUBMIT") || a.includes("RESUBMIT")) return "sky";
  return "neutral";
}

/**
 * Reusable sidebar card displaying document verification milestones
 * and, when present, the chronological Vertical Audit Timeline from approvals/escalations.
 */
export function ErpDocumentAuditCard({
  title = "Verification & Audit",
  entries = [],
  timeline,
  timelineLabel = "Vertical Audit Timeline",
}: ErpDocumentAuditCardProps) {
  const hasEntries = entries.length > 0;
  const hasTimeline = Boolean(timeline && timeline.length > 0);

  if (!hasEntries && !hasTimeline) return null;

  return (
    <ErpFormSectionCard icon={ShieldCheck} title={title}>
      {hasEntries ? (
        <dl className="mt-3 space-y-2.5 text-xs">
          {entries.map((entry) => (
            <div key={entry.label} className="flex items-start justify-between gap-2">
              <dt className="text-muted">{entry.label}</dt>
              <dd className="text-right text-ink">
                <span className="font-medium">{entry.actor}</span>
                {entry.statusHint ? (
                  <span className="block text-[10px] text-accent">{entry.statusHint}</span>
                ) : null}
                {entry.timestamp ? (
                  <span className="block font-mono text-[10px] text-muted">
                    {formatDateTimeId(entry.timestamp)}
                  </span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {hasTimeline && timeline ? (
        <div className={hasEntries ? "mt-4 border-t border-line pt-3.5" : "mt-3"}>
          <h4 className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            <Clock className="size-3" aria-hidden />
            <span>{timelineLabel}</span>
          </h4>
          <ol className="space-y-2 border-l-2 border-line pl-3">
            {timeline.map((step, idx) => (
              <li
                key={`${step.at}-${step.action}-${idx}`}
                className="rounded-lg border border-line bg-surface-2/70 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <ErpStatusBadge tone={resolveAuditActionTone(step.action)} shape="rounded">
                    {formatEnumLabel(step.action)}
                  </ErpStatusBadge>
                  <span className="font-mono text-[10px] text-muted">
                    {formatDateTimeId(step.at)}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                  <span className="font-medium text-ink/90">{step.actor_name}</span>
                  <ErpStatusBadge tone="surface" shape="rounded">
                    {formatEnumLabel(step.role)}
                  </ErpStatusBadge>
                </p>
                {step.notes ? (
                  <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed text-ink">
                    {step.notes}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </ErpFormSectionCard>
  );
}
