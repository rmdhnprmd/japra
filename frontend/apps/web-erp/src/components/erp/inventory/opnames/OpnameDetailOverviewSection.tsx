"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import { CalendarClock, ShieldCheck, UserCheck, UserRound } from "lucide-react";
import { InventoryDetailBranchIdentity } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailDocumentNumberPill,
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatDateTimeId } from "@/lib/workspace/formatters";

function resolveGovernanceCopy(opname: StockOpnameDto, tenantTimezone?: string | null) {
  switch (opname.status) {
    case "IN_PROGRESS":
      return {
        tone: "accent" as const,
        title: "Ready for Multi-Tier Approval",
        body: "Submitting locks further line edits and routes this opname to Approval Inbox. Approved variances post OPNAME_ADJ ledger entries automatically.",
      };
    case "APPROVED":
      return {
        tone: "accent" as const,
        title: "Approved & Posted to General Ledger",
        body: `Verified${opname.approved_by_name ? ` by ${opname.approved_by_name}` : ""}${opname.approved_at ? ` on ${formatDateTimeId(opname.approved_at, "", tenantTimezone)}` : ""}. Physical count snapshots are immutable for audit traceability.`,
      };
    case "REJECTED":
      return {
        tone: "danger" as const,
        title: "Session Rejected",
        body: `Rejected${opname.approved_by_name ? ` by ${opname.approved_by_name}` : ""}${opname.decided_at ? ` on ${formatDateTimeId(opname.decided_at, "", tenantTimezone)}` : ""}. This opname did not post stock or ledger adjustments.`,
      };
    case "CANCELLED":
      return {
        tone: "danger" as const,
        title: "Session Cancelled",
        body: "This opname session was cancelled before submission. Its document number remains archived in the audit trail and no stock or ledger adjustments were posted.",
      };
    default:
      return {
        tone: "warning" as const,
        title: "Awaiting Approval Decision",
        body: `Submitted ${formatDateTimeId(opname.submitted_at, "recently", tenantTimezone)}. Physical count lines are locked pending reviewer action.`,
      };
  }
}

/**
 * Quiet Luxury overview section for a Stock Opname detail sheet:
 * displays the counted branch identity, session timestamps/actors, and governance posture.
 */
export function OpnameDetailOverviewSection({
  opname,
  tenantTimezone,
}: {
  opname: StockOpnameDto;
  tenantTimezone?: string | null;
}) {
  const governanceCopy = resolveGovernanceCopy(opname, tenantTimezone);

  return (
    <ErpSplitFormSection
      title="Session Overview & Governance"
      description="Counted warehouse branch, session timestamps, and GL posting governance."
      actions={
        <ErpDetailDocumentNumberPill
          value={opname.opname_number}
          label="opname number"
        />
      }
    >
      <InventoryDetailBranchIdentity
        label="Counted Branch"
        name={opname.branch_name}
        fallbackName="Active Branch"
        code={opname.branch_code}
        unitName={opname.branch_unit_name}
        framed
      />

      <ErpDetailFieldGrid className="mt-6">
        <ErpDetailField icon={CalendarClock} label="Started At" mono>
          {formatDateTimeId(opname.started_at, "—", tenantTimezone)}
        </ErpDetailField>

        <ErpDetailField
          icon={CalendarClock}
          label="Submitted At"
          mono={Boolean(opname.submitted_at)}
          muted={!opname.submitted_at}
        >
          {opname.submitted_at
            ? formatDateTimeId(opname.submitted_at, "—", tenantTimezone)
            : opname.status === "CANCELLED"
              ? "Cancelled before submit"
              : "Pending submission"}
        </ErpDetailField>

        <ErpDetailField icon={UserRound} label="Auditor">
          {opname.created_by_name ?? "Staff"}
        </ErpDetailField>

        <ErpDetailField
          icon={UserCheck}
          label="Approved By"
          muted={!opname.approved_by_name}
        >
          {opname.approved_by_name ??
            (opname.status === "APPROVED" ? "Approver" : "Pending approval")}
        </ErpDetailField>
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
