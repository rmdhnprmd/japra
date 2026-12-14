"use client";

import type { SalesInvoiceDetailDto } from "@japra/api-contract";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSettlementBar,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesInvoiceAuditEntries,
  buildSalesInvoiceFinancialExtraRows,
  resolveSalesInvoiceBadgeTone,
  summarizeSalesInvoiceQuantities,
} from "./salesInvoiceUtils";

export function SalesInvoiceDetailSidebar({
  invoice,
  subtotal,
  taxAmount,
}: {
  invoice: SalesInvoiceDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  const totalQty = summarizeSalesInvoiceQuantities(invoice.lines);
  const showSettlementBar =
    invoice.status !== "DRAFT" && invoice.status !== "VOIDED";
  const creatorName = invoice.created_by_name?.trim() || "Sales Staff";

  const financialExtraRows = buildSalesInvoiceFinancialExtraRows(invoice);

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Invoice No.",
      value: invoice.invoice_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveSalesInvoiceBadgeTone(invoice.status)}>
          {formatEnumLabel(invoice.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Due Date",
      value: invoice.due_date ?? "—",
      mono: true,
      tone:
        invoice.status === "OVERDUE"
          ? "danger"
          : invoice.due_date
            ? "default"
            : "muted",
    },
    ...(invoice.tax_invoice_no
      ? [
          {
            label: "Faktur Pajak",
            value: invoice.tax_invoice_no,
            mono: true,
          },
        ]
      : []),
    ...(invoice.ar_payment_reference
      ? [
          {
            label: "AR Reference",
            value: invoice.ar_payment_reference,
            mono: true,
          },
        ]
      : []),
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: invoice.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(invoice.ar_verified_by_name
      ? [
          {
            label: "AR Verified By",
            value: invoice.ar_verified_by_name,
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Invoice Total"
          total={invoice.total_amount}
          summaryText={`${invoice.lines.length} line ${invoice.lines.length === 1 ? "item" : "items"} · ${totalQty} total qty`}
          subtotal={subtotal}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
          extraRows={financialExtraRows}
        />

        {showSettlementBar ? (
          <ErpDetailSettlementBar
            label="AR Settlement"
            paidAmount={invoice.paid_amount}
            totalAmount={invoice.total_amount}
            isOverdue={invoice.status === "OVERDUE"}
          />
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildSalesInvoiceAuditEntries(invoice)}
          timeline={invoice.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
