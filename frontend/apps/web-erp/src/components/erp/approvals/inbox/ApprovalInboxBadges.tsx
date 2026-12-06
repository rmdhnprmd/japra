"use client";

import type { ApprovalItemDto, ApprovalTabKey } from "@japra/api-contract";
import { formatSlaTimestamp } from "@/components/erp/shared/sla/slaUtils";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  APPROVAL_COUNTERPARTY_TONE,
  type ApprovalCounterpartyDisplay,
  isApprovalQueueStatus,
  resolveApprovalCounterparty,
  resolveApprovalDocumentDisplay,
} from "../approvalDisplayUtils";

/**
 * Computes shared presentation fields for desktop approval rows and mobile cards.
 */
export function resolveApprovalRowMeta(item: ApprovalItemDto, activeTab?: ApprovalTabKey) {
  const actionable = isApprovalQueueStatus(item.status);
  const documentDisplay = resolveApprovalDocumentDisplay(item);
  const counterparty = resolveApprovalCounterparty(item);
  const partyPicName = counterparty.picName?.trim() || null;

  return {
    actionable,
    documentDisplay,
    counterparty,
    partyPicName,
    hasPartyMeta: Boolean(counterparty.label || partyPicName),
    submittedLabel: formatSlaTimestamp(item.first_submitted_at, item.branch_timezone),
    decidedLabel: formatSlaTimestamp(item.decided_at, item.branch_timezone),
    dueLabel: formatSlaTimestamp(item.sla_due_at, item.branch_timezone),
    showDecided: activeTab === "history" || (activeTab === "my_submissions" && !actionable),
  };
}

/**
 * Compact branch and approval tier badges shared by desktop table rows and mobile cards.
 */
export function ApprovalContextBadges({
  branchCode,
  tierLevel,
}: {
  branchCode?: string | null;
  tierLevel: number;
}) {
  return (
    <>
      <ErpStatusBadge
        tone="surface"
        shape="rounded"
        className="border-transparent px-1.5 font-normal text-muted"
      >
        {branchCode ?? "HQ"}
      </ErpStatusBadge>
      <ErpStatusBadge
        tone="surface"
        shape="rounded"
        className="border-transparent px-1.5 font-normal text-muted"
      >
        Tier {tierLevel}
      </ErpStatusBadge>
    </>
  );
}

/**
 * Inline counterparty PIC name and type badge rendered inside a <p>-safe subtitle container.
 */
export function ApprovalCounterpartyMeta({
  counterparty,
  picName,
}: {
  counterparty: ApprovalCounterpartyDisplay;
  picName: string | null;
}) {
  if (!picName && !counterparty.label) {
    return null;
  }

  return (
    <>
      {picName ? <span className="truncate text-[10.5px] text-muted">{picName}</span> : null}
      {counterparty.label ? (
        <ErpStatusBadge
          tone={APPROVAL_COUNTERPARTY_TONE[counterparty.kind]}
          shape="rounded"
          className="shrink-0 border-transparent px-1.5 py-0 text-[10px] font-medium"
        >
          {counterparty.label}
        </ErpStatusBadge>
      ) : null}
    </>
  );
}
