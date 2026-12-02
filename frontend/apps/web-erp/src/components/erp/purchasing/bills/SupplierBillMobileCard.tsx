"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function formatSupplierBillRef(bill: SupplierBillDto): string {
  const vendorRef = bill.vendor_invoice_no ? `Inv: ${bill.vendor_invoice_no}` : "No vendor ref";
  return bill.po_number ? `${vendorRef} · PO: ${bill.po_number}` : vendorRef;
}

export function SupplierBillStatusBadge({ status }: { status: SupplierBillDto["status"] }) {
  return (
    <ErpStatusBadge tone={status === "CANCELLED" ? "danger" : "neutral"}>
      {formatEnumLabel(status)}
    </ErpStatusBadge>
  );
}

interface SupplierBillMobileCardProps {
  bill: SupplierBillDto;
  quickActions?: ErpRowActionItem[];
}

/**
 * Compact mobile card representation for a single Supplier Bill row.
 */
export function SupplierBillMobileCard({ bill, quickActions }: SupplierBillMobileCardProps) {
  const detailHref = `/purchasing/bills/${bill.id}`;

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {bill.bill_number}
        </Link>
      }
      badges={<SupplierBillStatusBadge status={bill.status} />}
      subtitle={<span className="block truncate">{bill.supplier_name ?? "—"}</span>}
      meta={<span className="font-mono text-[10.5px]">{formatSupplierBillRef(bill)}</span>}
      totalAmount={formatIdr(bill.total_amount)}
      summarySlot={
        <span className="font-mono text-[11px]">
          Due {bill.due_date ?? "—"}
          {bill.paid_amount > 0 ? ` · Paid ${formatIdr(bill.paid_amount)}` : ""}
        </span>
      }
      quickActions={quickActions}
      quickActionsAriaLabel={`Actions for bill ${bill.bill_number}`}
      detailHref={detailHref}
      detailLabel="Details"
    />
  );
}
