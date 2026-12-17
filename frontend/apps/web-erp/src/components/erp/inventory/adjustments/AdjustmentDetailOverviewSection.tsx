"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import {
  BookOpen,
  Calendar,
  CalendarClock,
  MessageSquareText,
  ShieldCheck,
  Tag,
  UserCheck,
  UserRound,
} from "lucide-react";
import { InventoryDetailBranchIdentity } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailDocumentNumberPill,
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatDateTimeId } from "@/lib/workspace/formatters";
import { resolveReasonBadgeTone, resolveReasonMeta } from "./adjustmentUtils";

function resolveGovernanceCopy(
  adjustment: StockAdjustmentDto,
  tenantTimezone?: string | null,
) {
  switch (adjustment.status) {
    case "DRAFT":
      return {
        tone: "accent" as const,
        title: "Ready for Approval Submission",
        body: "Submitting locks draft line quantities and routes this adjustment to Approval Inbox. Approved adjustments post STOCK_ADJ ledger entries automatically.",
      };
    case "APPROVED":
      return {
        tone: "accent" as const,
        title: "Approved & Posted to General Ledger",
        body: `Verified${adjustment.approved_by_name ? ` by ${adjustment.approved_by_name}` : ""}${adjustment.approved_at ? ` on ${formatDateTimeId(adjustment.approved_at, "", tenantTimezone)}` : ""}. Quantity deltas and cost snapshots are immutable for audit traceability.`,
      };
    case "CANCELLED":
      return {
        tone: "danger" as const,
        title: "Draft Cancelled",
        body: "This stock adjustment draft was cancelled before approval. Its document number remains archived in the audit trail with zero stock or General Ledger impact.",
      };
    default:
      return {
        tone: "warning" as const,
        title: "Awaiting Approval Decision",
        body: `Submitted ${formatDateTimeId(adjustment.submitted_at, "recently", tenantTimezone)}. Adjustment lines are locked pending reviewer action.`,
      };
  }
}

/**
 * Quiet Luxury overview section for a Stock Adjustment detail sheet:
 * displays the adjusted branch identity, classification & GL mapping, actor metadata, and governance posture.
 */
export function AdjustmentDetailOverviewSection({
  adjustment,
  tenantTimezone,
}: {
  adjustment: StockAdjustmentDto;
  tenantTimezone?: string | null;
}) {
  const reasonMeta = resolveReasonMeta(adjustment.reason_code);
  const governanceCopy = resolveGovernanceCopy(adjustment, tenantTimezone);
  const decisionNotes = adjustment.decision_notes?.trim();

  return (
    <ErpSplitFormSection
      title="Adjustment Overview & Governance"
      description="Affected warehouse branch, reason classification, GL posting rule, and approval posture."
      actions={
        <ErpDetailDocumentNumberPill
          value={adjustment.adjustment_number}
          label="adjustment number"
        />
      }
    >
      <InventoryDetailBranchIdentity
        label="Adjusted Branch"
        name={adjustment.branch_name}
        fallbackName="Active Branch"
        code={adjustment.branch_code}
        unitName={adjustment.branch_unit_name}
        framed
      />

      <ErpDetailFieldGrid className="mt-6">
        <ErpDetailField icon={Calendar} label="Adjustment Date" mono>
          {formatDateId(adjustment.adjustment_date, "—")}
        </ErpDetailField>

        <ErpDetailField icon={Tag} label="Reason & Direction">
          <ErpStatusBadge
            tone={resolveReasonBadgeTone(adjustment.reason_code)}
            mono={false}
            shape="pill"
          >
            {reasonMeta.label}
          </ErpStatusBadge>
        </ErpDetailField>

        <ErpDetailField icon={UserRound} label="Prepared By">
          {adjustment.created_by_name?.trim() || "Warehouse Staff"}
        </ErpDetailField>

        <ErpDetailField
          icon={UserCheck}
          label="Approved By"
          muted={!adjustment.approved_by_name}
        >
          {adjustment.approved_by_name?.trim() ||
            (adjustment.status === "APPROVED"
              ? "Approver"
              : adjustment.status === "CANCELLED"
                ? "Cancelled before approval"
                : "Pending approval")}
        </ErpDetailField>

        <ErpDetailField
          icon={CalendarClock}
          label="Submitted At"
          mono={Boolean(adjustment.submitted_at)}
          muted={!adjustment.submitted_at}
        >
          {adjustment.submitted_at
            ? formatDateTimeId(adjustment.submitted_at, "—", tenantTimezone)
            : adjustment.status === "CANCELLED"
              ? "Cancelled before submit"
              : "Pending submission"}
        </ErpDetailField>

        <ErpDetailField icon={BookOpen} label="GL Posting Rule" mono>
          {reasonMeta.glHint}
        </ErpDetailField>

        {decisionNotes ? (
          <ErpDetailField
            icon={MessageSquareText}
            label="Reviewer Decision Notes"
            fullWidth
          >
            <span className="whitespace-pre-wrap">{decisionNotes}</span>
          </ErpDetailField>
        ) : null}
      </ErpDetailFieldGrid>

      <div className="mt-6">
        <ErpGovernanceNote
          icon={ShieldCheck}
          tone={governanceCopy.tone}
          title={governanceCopy.title}
        >
          {governanceCopy.body}
        </ErpGovernanceNote>
      </div>
    </ErpSplitFormSection>
  );
}
