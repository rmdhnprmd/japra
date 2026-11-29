"use client";

import type { ReactNode } from "react";
import type { SupplierBillDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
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
  actions: ReactNode;
}

/**
 * Compact mobile card representation for a single Supplier Bill row.
 */
export function SupplierBillMobileCard({ bill, actions }: SupplierBillMobileCardProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="whitespace-nowrap font-mono text-xs font-semibold text-accent">
            {bill.bill_number}
          </p>
          <p className="mt-1.5 truncate text-xs font-medium text-ink">
            {bill.supplier_name ?? "—"}
          </p>
          <p className="mt-1 font-mono text-[10.5px] text-muted">
            {formatSupplierBillRef(bill)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SupplierBillStatusBadge status={bill.status} />
          {actions}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/70 pt-3.5 font-mono text-xs">
        <span className="whitespace-nowrap text-[11px] text-muted">
          Due: {bill.due_date ?? "—"}
        </span>
        <span className="whitespace-nowrap font-semibold text-ink">
          {formatIdr(bill.total_amount)}
        </span>
      </div>
    </div>
  );
}
