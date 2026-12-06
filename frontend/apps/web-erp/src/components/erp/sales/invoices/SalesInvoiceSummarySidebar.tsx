"use client";

import type {
  CustomerDto,
  SalesOrderDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { FileCheck2, Landmark, Save } from "lucide-react";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentSummaryRail } from "@/components/erp/shared/documents/ErpDocumentSummaryRail";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface SalesInvoiceSummarySidebarProps {
  user: WorkspaceContextDto["user"] | undefined;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedOrder: SalesOrderDto | null;
  selectedCustomer: CustomerDto | null;
  dueDate: string;
  taxInvoiceNo: string;
  lineCount: number;
  hasValidLines: boolean;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submitting: boolean;
  submitIntent: "issue" | "draft";
  onSelectIntent: (intent: "issue" | "draft") => void;
}

const REQUIRED_STEPS = 3;

export function SalesInvoiceSummarySidebar({
  user,
  branch,
  selectedOrder,
  selectedCustomer,
  dueDate,
  taxInvoiceNo,
  lineCount,
  hasValidLines,
  totals,
  canSubmit,
  submitting,
  submitIntent,
  onSelectIntent,
}: SalesInvoiceSummarySidebarProps) {
  const customerDisplayName =
    selectedCustomer?.name ?? selectedOrder?.customer_name ?? "Not selected";

  const hasCustomerOrOrder = Boolean(selectedOrder || selectedCustomer);
  const completedRequired = [
    Boolean(branch),
    hasCustomerOrOrder,
    Boolean(dueDate.trim()) && hasValidLines,
  ].filter(Boolean).length;
  const ready = completedRequired === REQUIRED_STEPS;

  const itemsSummary = `${lineCount} ${lineCount === 1 ? "line" : "lines"} · ${formatGroupedNumber(totals.totalQty)} ${
    totals.totalQty === 1 ? "unit" : "units"
  }`;

  return (
    <ErpDocumentSummaryRail
      title="Invoice Summary"
      statusLabel={
        selectedOrder
          ? "Locked to confirmed Sales Order totals"
          : "Totals update as you edit lines"
      }
      ready={ready}
      readyText="Ready to issue"
      draftText={`Draft · ${completedRequired}/${REQUIRED_STEPS} required`}
      totalLabel="Invoice Grand Total"
      totals={totals}
      itemsSummary={itemsSummary}
      rows={[
        { label: "Branch", value: branch ? branch.name : "—" },
        {
          label: "Customer",
          value: customerDisplayName,
          avatar:
            selectedCustomer || selectedOrder?.customer_name
              ? {
                  src: selectedCustomer?.avatar_data_url,
                  name: customerDisplayName,
                }
              : undefined,
        },
        {
          label: "Source",
          mono: Boolean(selectedOrder),
          value: selectedOrder ? selectedOrder.so_number : "Manual Invoice",
        },
        {
          label: "Due Date",
          mono: true,
          value: dueDate || "—",
        },
        ...(taxInvoiceNo.trim()
          ? [
              {
                label: "Faktur Pajak",
                mono: true,
                value: taxInvoiceNo.trim(),
              },
            ]
          : []),
      ]}
      signatureUser={user}
      signatureTitle="Invoice Creator Signature"
      signatureMissingDescription="Set up your signature in Settings to attach it automatically to draft and issued Sales Invoices."
      governance={{
        icon: Landmark,
        title: "AR & GL Recognition",
        description: (
          <>
            Issuing posts Debit{" "}
            <span className="font-mono text-ink">1120</span> Accounts
            Receivable, Credit Sales Revenue, and Credit VAT Output (PPN) to the
            General Ledger. Saving as Draft holds the invoice without posting GL
            until issued.
          </>
        ),
      }}
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: FileCheck2,
        label: "Issue Sales Invoice",
        pendingLabel: "Issuing Invoice...",
        isPending: submitting && submitIntent === "issue",
        onClick: () => onSelectIntent("issue"),
      }}
      secondaryAction={{
        icon: Save,
        label: "Save as Draft",
        pendingLabel: "Saving Draft...",
        isPending: submitting && submitIntent === "draft",
        onClick: () => onSelectIntent("draft"),
      }}
      cancelHref="/sales/invoices"
      cancelLabel="Cancel & Return to Sales Invoices"
    />
  );
}
