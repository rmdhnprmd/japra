"use client";

import type { ApprovalTimelineEntryDto } from "@japra/api-contract";
import { ShieldCheck } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpAuditTimelineRow } from "./ErpAuditTimelineRow";
import {
  buildUnifiedAuditNodes,
  resolveAuditActionTone,
  type ErpDocumentAuditEntry,
} from "./erpAuditCardHelpers";

export { resolveAuditActionTone, type ErpDocumentAuditEntry };

interface ErpDocumentAuditCardProps {
  title?: string;
  entries?: ReadonlyArray<ErpDocumentAuditEntry>;
  timeline?: ReadonlyArray<ApprovalTimelineEntryDto> | null;
  timelineLabel?: string;
  timezoneLabel?: string;
  variant?: "card" | "sheet";
}

/**
 * Reusable sidebar card displaying unified document verification & audit milestones
 * in a clean vertical timeline layout.
 */
export function ErpDocumentAuditCard({
  title = "Verification & Audit",
  entries = [],
  timeline,
  timezoneLabel = "ALL TIMES WIB",
  variant = "card",
}: ErpDocumentAuditCardProps) {
  const nodes = buildUnifiedAuditNodes(entries, timeline);

  if (nodes.length === 0) return null;

  const timelineList = (
    <ol className={variant === "sheet" ? "mt-3.5" : "mt-4"}>
      {nodes.map((node, idx) => (
        <ErpAuditTimelineRow
          key={node.key}
          node={node}
          isLast={idx === nodes.length - 1}
        />
      ))}
    </ol>
  );

  if (variant === "sheet") {
    return (
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold tracking-tight text-ink">{title}</h3>
          {timezoneLabel ? (
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {timezoneLabel}
            </span>
          ) : null}
        </div>
        {timelineList}
      </div>
    );
  }

  return (
    <ErpFormSectionCard
      icon={ShieldCheck}
      title={title}
      actions={
        timezoneLabel ? (
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
            {timezoneLabel}
          </span>
        ) : null
      }
    >
      {timelineList}
    </ErpFormSectionCard>
  );
}
