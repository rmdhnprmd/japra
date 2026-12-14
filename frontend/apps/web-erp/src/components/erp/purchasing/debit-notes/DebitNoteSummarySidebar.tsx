"use client";

import type {
  DebitNoteReturnType,
  SupplierBillDto,
  SupplierDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { RotateCcw, Save, Send } from "lucide-react";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import type { DraftDebitNoteTotals } from "./debitNoteLineUtils";
import { formatReturnTypeLabel } from "./debitNoteUtils";
import type { DebitNoteSubmitMode } from "./useCreateDebitNoteForm";

interface DebitNoteSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedSupplier: SupplierDto | null;
  selectedBill: SupplierBillDto | null;
  returnType: DebitNoteReturnType;
  reason: string;
  hasValidLines: boolean;
  lineCount: number;
  selectedSkuCount: number;
  totals: DraftDebitNoteTotals;
  canSubmit: boolean;
  submittingMode: DebitNoteSubmitMode | null;
  onSelectSubmitMode: (mode: DebitNoteSubmitMode) => void;
}

const REQUIRED_STEPS = 4;

export function DebitNoteSummarySidebar({
  user,
  branch,
  selectedSupplier,
  selectedBill,
  returnType,
  reason,
  hasValidLines,
  lineCount,
  selectedSkuCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: DebitNoteSummarySidebarProps) {
  const completedRequired = [
    Boolean(branch),
    Boolean(selectedSupplier),
    Boolean(reason.trim()),
    hasValidLines,
  ].filter(Boolean).length;

  const ready = completedRequired === REQUIRED_STEPS;
  const itemsSummary = `${lineCount} ${lineCount === 1 ? "line" : "lines"} (${selectedSkuCount} SKU · ${formatGroupedNumber(totals.totalQty)} ${totals.totalQty === 1 ? "unit" : "units"})`;

  return (
    <ErpDocumentSummaryRail
      title="Debit Note Summary"
      statusLabel="Totals update as you edit debit lines"
      ready={ready}
      readyText="Ready to submit"
      draftText={`Draft · ${completedRequired}/${REQUIRED_STEPS} required`}
      totalLabel="Debit Note Total"
      totals={totals}
      itemsSummary={itemsSummary}
      rows={[
        {
          label: "Branch",
          value: branch ? branch.name : "—",
        },
        {
          label: "Supplier",
          value: selectedSupplier?.name ?? "Not selected",
          avatar: selectedSupplier
            ? {
                src: selectedSupplier.avatar_data_url,
                name: selectedSupplier.name,
              }
            : undefined,
        },
        {
          label: "Return Type",
          value: formatReturnTypeLabel(returnType),
        },
        {
          label: "Linked Bill",
          mono: Boolean(selectedBill),
          value: selectedBill ? selectedBill.bill_number : "Standalone Credit",
        },
      ]}
      signatureUser={user}
      signatureTitle="Debit Note Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft and submitted Debit Notes."
      governance={{
        icon: RotateCcw,
        title: "Purchasing Return & AP Flow",
        description: (
          <>
            After{" "}
            <span className="font-mono text-ink">Approval Inbox</span> sign-off,
            {returnType === "PHYSICAL_RETURN" ? (
              <>
                {" "}
                Warehouse dispatches the physical goods (
                <span className="font-mono text-ink">2105 / 1130</span>) before
                Accountant posts the AP / Supplier Credit journal.
              </>
            ) : (
              <>
                {" "}
                Accountant can immediately post the AP debit (
                <span className="font-mono text-ink">2101</span>) or Supplier
                Credit (<span className="font-mono text-ink">1125</span>) journal.
              </>
            )}
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submittingMode !== null}
      primaryAction={{
        icon: Send,
        label: "Save & Submit for Approval",
        pendingLabel: "Creating & Submitting...",
        isPending: submittingMode === "submit",
        onClick: () => onSelectSubmitMode("submit"),
      }}
      secondaryAction={{
        icon: Save,
        label: "Save as Draft",
        pendingLabel: "Saving Draft...",
        isPending: submittingMode === "draft",
        onClick: () => onSelectSubmitMode("draft"),
      }}
      cancelHref="/purchasing/debit-notes"
      cancelLabel="Cancel & Return to Debit Notes"
    />
  );
}
