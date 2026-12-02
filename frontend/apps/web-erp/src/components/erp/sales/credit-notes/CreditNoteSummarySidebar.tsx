"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { Save, Send } from "lucide-react";
import { SalesDocumentSummarySidebar } from "@/components/erp/sales/shared/SalesDocumentSummarySidebar";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import type { CreditNoteSubmitMode } from "@/components/erp/sales/credit-notes/useCreateCreditNoteForm";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteSummarySidebarProps {
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedInvoice: SalesInvoiceDto | null;
  lineCount: number;
  selectedSkuCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submittingMode: CreditNoteSubmitMode | null;
  onSelectSubmitMode: (mode: CreditNoteSubmitMode) => void;
}

export function CreditNoteSummarySidebar({
  branch,
  selectedInvoice,
  lineCount,
  selectedSkuCount,
  totals,
  canSubmit,
  submittingMode,
  onSelectSubmitMode,
}: CreditNoteSummarySidebarProps) {
  return (
    <SalesDocumentSummarySidebar
      title="Credit Note Summary"
      branch={branch}
      extraRows={[
        {
          label: "Sales Invoice",
          mono: true,
          value: selectedInvoice
            ? selectedInvoice.invoice_number
            : "Not selected",
        },
        {
          label: "Customer",
          value: selectedInvoice?.customer_name ?? "—",
        },
        ...(selectedInvoice
          ? [
              {
                label: "Invoice Balance",
                mono: true,
                bold: false,
                value: formatIdr(selectedInvoice.remaining_balance),
              },
            ]
          : []),
      ]}
      itemsSummaryLabel="Credit Lines"
      itemsSummaryValue={`${lineCount} ${lineCount === 1 ? "line" : "lines"} (${selectedSkuCount} SKU · ${totals.totalQty} ${
        totals.totalQty === 1 ? "unit" : "units"
      })`}
      totals={totals}
      cancelHref="/sales/credit-notes"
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
      flowNoticeTitle="Credit Note Flow"
      flowNotice={
        <>
          Drafts can be reviewed before sending to{" "}
          <span className="font-mono text-ink">Approval Inbox</span>. After
          approval, Warehouse receives{" "}
          <span className="font-mono text-ink">AVAILABLE</span> returns back to
          stock and Accountant posts the{" "}
          <span className="font-mono text-ink">4102 / 1120</span> AR reversal.
        </>
      }
    />
  );
}
