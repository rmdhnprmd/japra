"use client";

import type { SalesInvoiceDto, WorkspaceContextDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { RotateCcw, Save, Send } from "lucide-react";
import type { CreditNoteSubmitMode } from "@/components/erp/sales/credit-notes/useCreateCreditNoteForm";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface CreditNoteSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedInvoice: SalesInvoiceDto | null;
  reason: string;
  hasValidLines: boolean;
  lineCount: number;
  selectedSkuCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submittingMode: CreditNoteSubmitMode | null;
  onSelectSubmitMode: (mode: CreditNoteSubmitMode) => void;
}

const REQUIRED_STEPS = 4;

export function CreditNoteSummarySidebar({
  user,
  branch,
  selectedInvoice,
  reason,
  hasValidLines,
  lineCount,
  selectedSkuCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: CreditNoteSummarySidebarProps) {
  const creditableBalance = selectedInvoice
    ? (selectedInvoice.creditable_balance ?? selectedInvoice.remaining_balance)
    : null;
  const exceedsCreditableBalance =
    creditableBalance !== null && totals.total > creditableBalance;

  const completedRequired = [
    Boolean(branch),
    Boolean(selectedInvoice),
    Boolean(reason.trim()),
    hasValidLines,
  ].filter(Boolean).length;
  const ready = completedRequired === REQUIRED_STEPS && !exceedsCreditableBalance;

  const draftText = exceedsCreditableBalance
    ? "Exceeds creditable balance"
    : `Draft · ${completedRequired}/${REQUIRED_STEPS} required`;

  const itemsSummary = `${lineCount} ${lineCount === 1 ? "line" : "lines"} (${selectedSkuCount} SKU · ${formatGroupedNumber(totals.totalQty)} ${
    totals.totalQty === 1 ? "unit" : "units"
  })`;

  const customerName = selectedInvoice?.customer_name ?? "—";

  return (
    <ErpDocumentSummaryRail
      title="Credit Note Summary"
      statusLabel="Totals update as you edit credit lines"
      ready={ready}
      readyText="Ready to submit"
      draftText={draftText}
      totalLabel="Credit Note Total"
      totals={totals}
      itemsSummary={itemsSummary}
      rows={[
        {
          label: "Branch",
          value: branch ? branch.name : "—",
        },
        {
          label: "Sales Invoice",
          mono: Boolean(selectedInvoice),
          value: selectedInvoice
            ? selectedInvoice.invoice_number
            : "Not selected",
        },
        {
          label: "Customer",
          value: customerName,
          avatar: selectedInvoice
            ? {
                src: selectedInvoice.customer_avatar_data_url,
                name: selectedInvoice.customer_name ?? "Customer",
              }
            : undefined,
        },
        ...(selectedInvoice
          ? [
              {
                label: "Creditable Balance",
                mono: true,
                value: formatIdr(creditableBalance ?? 0),
              },
            ]
          : []),
      ]}
      signatureUser={user}
      signatureTitle="Credit Note Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft and submitted Credit Notes."
      extraContent={
        exceedsCreditableBalance ? (
          <ErpCallout tone="warning" size="sm">
            Total exceeds invoice creditable balance (
            {formatIdr(creditableBalance ?? 0)}).
          </ErpCallout>
        ) : undefined
      }
      governance={{
        icon: RotateCcw,
        title: "Credit Note Flow",
        description: (
          <>
            Drafts can be reviewed before sending to{" "}
            <span className="font-mono text-ink">Approval Inbox</span>. After
            approval, Warehouse receives{" "}
            <span className="font-mono text-ink">AVAILABLE</span> returns back
            to stock and Accountant posts the{" "}
            <span className="font-mono text-ink">4102 / 1120</span> AR reversal.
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
      cancelHref="/sales/credit-notes"
      cancelLabel="Cancel & Return to Credit Notes"
    />
  );
}
