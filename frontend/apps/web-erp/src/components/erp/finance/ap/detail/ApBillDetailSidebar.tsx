"use client";

import type { ApBillDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { formatCompactSodPath } from "@/components/erp/finance/ap/apBillsUtils";
import { BILL_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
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
  formatDateId,
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";

export function ApBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
}: {
  bill: ApBillDetailDto;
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

  const financialExtraRows: ErpDetailSpecRow[] = [
    {
      label: "Paid Amount",
      value: formatIdr(bill.paid_amount),
      mono: true,
      tone: bill.paid_amount > 0 ? "positive" : "muted",
    },
    {
      label: "Open AP Balance",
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
        <ErpStatusBadge tone={BILL_STATUS_TONES[bill.status] ?? "neutral"} mono={false}>
          {formatEnumLabel(bill.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "SoD Routing",
      value: formatCompactSodPath(bill.sod_path),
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
        "Direct Bill"
      ),
      mono: Boolean(bill.purchase_order_id),
      tone: bill.purchase_order_id ? "default" : "muted",
    },
    {
      label: "Due Date",
      value: formatDateId(bill.due_date),
      mono: true,
      tone: isOverdue ? "danger" : bill.due_date ? "default" : "muted",
    },
    {
      label: "Created By",
      value: creatorName,
      avatar: {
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
    ...(bill.last_payment_reference
      ? [{ label: "Payment Ref", value: bill.last_payment_reference, mono: true }]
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
            paidAmount={bill.paid_amount}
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
