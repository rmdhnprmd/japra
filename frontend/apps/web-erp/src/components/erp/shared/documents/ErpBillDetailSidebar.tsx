"use client";

import type { ApprovalTimelineEntryDto } from "@japra/api-contract";
import Link from "next/link";
import {
  buildSupplierBillAuditEntries,
  type SupplierBillAuditSource,
} from "@/components/erp/shared/documents/billAuditHelpers";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSettlementBar,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";

export interface ErpBillSidebarLine {
  qty: number;
}

export interface ErpBillSidebarData extends SupplierBillAuditSource {
  bill_number: string;
  status: string;
  lines: ReadonlyArray<ErpBillSidebarLine>;
  total_amount: number;
  paid_amount: number;
  debited_amount?: number | null;
  purchase_order_id?: string | null;
  po_number?: string | null;
  due_date?: string | null;
  created_by_avatar_data_url?: string | null;
  audit_timeline?: ReadonlyArray<ApprovalTimelineEntryDto> | null;
}

export interface ErpBillDetailSidebarProps {
  bill: ErpBillSidebarData;
  subtotal: number;
  taxAmount: number;
  outstanding: number;
  statusTone: ErpStatusBadgeTone;
  statusBadgeMono?: boolean;
  openBalanceLabel?: string;
  nonPoLabel?: string;
  extraSpecRowsAfterStatus?: ReadonlyArray<ErpDetailSpecRow>;
  formatDueDate?: (dueDate: string | null | undefined) => string;
}

/**
 * Shared Quiet Luxury bill dossier rail used across Finance AP and Purchasing Supplier Bill detail views.
 */
export function ErpBillDetailSidebar({
  bill,
  subtotal,
  taxAmount,
  outstanding,
  statusTone,
  statusBadgeMono = false,
  openBalanceLabel = "Outstanding",
  nonPoLabel = "Non-PO",
  extraSpecRowsAfterStatus = [],
  formatDueDate = formatDateId,
}: ErpBillDetailSidebarProps) {
  const totalQty = bill.lines.reduce((sum, l) => sum + l.qty, 0);
  const isCancelled = bill.status === "CANCELLED";
  const isOverdue = bill.status === "OVERDUE";
  const creatorName = bill.created_by_name?.trim() || "Staff";
  const debitedAmount = bill.debited_amount ?? 0;
  const showSettlementBar =
    bill.status !== "DRAFT" && !isCancelled && bill.total_amount > 0;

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
      label: openBalanceLabel,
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
        <ErpStatusBadge tone={statusTone} mono={statusBadgeMono}>
          {formatEnumLabel(bill.status)}
        </ErpStatusBadge>
      ),
    },
    ...extraSpecRowsAfterStatus,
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
        nonPoLabel
      ),
      mono: Boolean(bill.purchase_order_id),
      tone: bill.purchase_order_id ? "default" : "muted",
    },
    {
      label: "Due Date",
      value: formatDueDate(bill.due_date),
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
