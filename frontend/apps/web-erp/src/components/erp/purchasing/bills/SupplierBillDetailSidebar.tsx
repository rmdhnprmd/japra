"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { buildSupplierBillAuditEntries } from "@/components/erp/shared/documents/billAuditHelpers";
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
import {
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import { resolveSupplierBillBadgeTone } from "./supplierBillsWorkspaceUtils";

export function SupplierBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: SupplierBillDetailDto;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
}) {
  const totalQty = bill.lines.reduce((sum, l) => sum + l.qty, 0);
  const isCancelled = bill.status === "CANCELLED";
  const isOverdue = bill.status === "OVERDUE";
  const creatorName = bill.created_by_name?.trim() || "Staff";

  const showSettlementBar =
    bill.status !== "DRAFT" && !isCancelled && bill.total_amount > 0;

  const debitedAmount = bill.debited_amount ?? 0;

  const financialExtraRows: ErpDetailSpecRow[] = [
    {
      label: "Paid Amount",
      value: formatIdr(bill.paid_amount),
      mono: true,
      tone: bill.paid_amount > 0 ? "positive" : "muted",
    },
    ...(debitedAmount > 0
      ? [
          {
            label: "Debited (DN)",
            value: formatIdr(debitedAmount),
            mono: true,
            tone: "positive" as const,
          },
        ]
      : []),
    {
      label: "Outstanding",
      value: formatIdr(outstanding),
      mono: true,
      tone:
        outstanding <= 0
          ? "positive"
          : isOverdue
            ? "danger"
            : "default",
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Bill No.",
      value: bill.bill_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveSupplierBillBadgeTone(bill.status)}>
          {formatEnumLabel(bill.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Linked PO",
      value: bill.purchase_order_id ? (
        <Link
          href={`/purchasing/orders/${bill.purchase_order_id}`}
          className="text-accent hover:underline"
        >
          {bill.po_number ?? bill.purchase_order_id}
        </Link>
      ) : (
        "Non-PO"
      ),
      mono: Boolean(bill.purchase_order_id),
      tone: bill.purchase_order_id ? "default" : "muted",
    },
    {
      label: "Due Date",
      value: bill.due_date ?? "—",
      mono: true,
      tone: isOverdue ? "danger" : bill.due_date ? "default" : "muted",
    },
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: bill.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(bill.verified_by_name
      ? [{ label: "Verified By", value: bill.verified_by_name }]
      : []),
    ...(bill.approved_by_name
      ? [{ label: "Approved By", value: bill.approved_by_name }]
      : []),
    ...(bill.paid_by_name
      ? [{ label: "Paid By", value: bill.paid_by_name }]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={isCancelled ? "Cancelled Bill Total" : "Bill Total"}
          total={bill.total_amount}
          totalTone={isCancelled ? "muted" : "default"}
          summaryText={`${bill.lines.length} line ${bill.lines.length === 1 ? "item" : "items"} · ${formatGroupedNumber(totalQty)} total qty`}
          subtotal={subtotal}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
          extraRows={financialExtraRows}
        />

        {showSettlementBar ? (
          <ErpDetailSettlementBar
            label="AP Settlement"
            paidAmount={bill.paid_amount + debitedAmount}
            totalAmount={bill.total_amount}
            isOverdue={isOverdue}
          />
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildSupplierBillAuditEntries(bill)}
          timeline={bill.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
