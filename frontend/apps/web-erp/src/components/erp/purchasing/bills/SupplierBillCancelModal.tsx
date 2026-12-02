"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpModalFrame";
import { formatIdr } from "@/lib/workspace/formatters";

interface SupplierBillCancelModalProps {
  open: boolean;
  bill: SupplierBillDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (billId: string) => Promise<boolean>;
}

export function SupplierBillCancelModal({
  open,
  bill,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: SupplierBillCancelModalProps) {
  return (
    <ErpConfirmModal
      open={open && Boolean(bill)}
      onClose={onClose}
      onExited={onExited}
      ariaLabel={bill ? `Cancel Draft Bill · ${bill.bill_number}` : "Cancel Draft Supplier Bill"}
      eyebrow={bill?.bill_number}
      title="Cancel Draft Supplier Bill"
      errorMessage={errorMessage}
      submitting={submitting}
      cancelLabel="Keep Draft"
      confirmLabel={submitting ? "Cancelling..." : "Cancel Draft Bill"}
      onConfirm={() => {
        if (bill) void onConfirm(bill.id);
      }}
    >
      {bill ? (
        <>
          <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
            <p className="font-medium text-ink">
              {bill.supplier_name ?? "Supplier"} · {bill.branch_name ?? "Branch"}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              {bill.lines.length} item(s) · Total {formatIdr(bill.total_amount)}
              {bill.vendor_invoice_no ? ` · Inv: ${bill.vendor_invoice_no}` : ""}
            </p>
          </div>

          <p className="leading-relaxed text-muted">
            This draft Supplier Bill will be marked{" "}
            <span className="font-mono font-semibold text-danger-ink">CANCELLED</span> and locked
            from editing or 3-Way Match submission. Its bill number stays preserved in the audit
            trail.
          </p>
        </>
      ) : null}
    </ErpConfirmModal>
  );
}
