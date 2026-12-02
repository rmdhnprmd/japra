"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
import { FileCheck2 } from "lucide-react";
import { SalesDocumentSummarySidebar } from "@/components/erp/sales/shared/SalesDocumentSummarySidebar";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

interface SalesInvoiceSummarySidebarProps {
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  selectedOrder: SalesOrderDto | null;
  selectedCustomer: CustomerDto | null;
  dueDate: string;
  taxInvoiceNo: string;
  lineCount: number;
  totals: DraftSalesTotals;
  canSubmit: boolean;
  submitting: boolean;
}

export function SalesInvoiceSummarySidebar({
  branch,
  selectedOrder,
  selectedCustomer,
  dueDate,
  taxInvoiceNo,
  lineCount,
  totals,
  canSubmit,
  submitting,
}: SalesInvoiceSummarySidebarProps) {
  const customerDisplayName =
    selectedCustomer?.name ?? selectedOrder?.customer_name ?? "Not selected";

  return (
    <SalesDocumentSummarySidebar
      title="Invoice Summary"
      branch={branch}
      extraRows={[
        {
          label: "Customer",
          value: customerDisplayName,
        },
        {
          label: "Source",
          mono: Boolean(selectedOrder),
          bold: Boolean(selectedOrder),
          value: selectedOrder ? selectedOrder.so_number : "Manual Invoice",
        },
        {
          label: "Due Date",
          mono: true,
          bold: false,
          value: dueDate || "—",
        },
        ...(taxInvoiceNo.trim()
          ? [
              {
                label: "Faktur Pajak",
                mono: true,
                bold: false,
                value: taxInvoiceNo.trim(),
              },
            ]
          : []),
      ]}
      itemsSummaryLabel="Lines"
      itemsSummaryValue={`${lineCount} ${lineCount === 1 ? "line" : "lines"} · ${totals.totalQty} ${
        totals.totalQty === 1 ? "unit" : "units"
      }`}
      totals={totals}
      cancelHref="/sales/invoices"
      canSubmit={canSubmit}
      submitting={submitting}
      primaryAction={{
        icon: FileCheck2,
        label: "Issue Sales Invoice",
        pendingLabel: "Issuing Invoice...",
        isPending: submitting,
        onClick: () => {},
      }}
      flowNoticeTitle="AR & GL Recognition"
      flowNotice="Issuing this invoice immediately posts Debit 1120 Accounts Receivable, Credit Sales Revenue, and Credit VAT Output (PPN) to the General Ledger."
    />
  );
}
