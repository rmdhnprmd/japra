"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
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
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-md"
      ariaLabel={bill ? `Cancel Draft Bill · ${bill.bill_number}` : "Cancel Draft Supplier Bill"}
    >
      {bill ? (
        <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between border-b border-line pb-3">
            <div>
              <p className="font-mono text-[11px] font-semibold text-danger-ink">
                {bill.bill_number}
              </p>
              <h2 className="font-display text-base font-semibold text-ink">
                Cancel Draft Supplier Bill
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
            >
              Close
            </button>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            {errorMessage ? (
              <div className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-danger-ink">
                {errorMessage}
              </div>
            ) : null}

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
          </div>

          <div className="mt-5 flex justify-end gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              Keep Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onConfirm(bill.id)}
              className="rounded-lg border border-danger-border bg-danger-soft px-4 py-2 text-xs font-semibold text-danger-ink transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Cancelling..." : "Cancel Draft Bill"}
            </button>
          </div>
        </div>
      ) : null}
    </ErpModal>
  );
}
