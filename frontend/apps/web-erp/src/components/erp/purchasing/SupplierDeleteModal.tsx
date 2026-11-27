"use client";

import type { SupplierDto } from "@japra/api-contract";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";

interface SupplierDeleteModalProps {
  open: boolean;
  supplier: SupplierDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (supplierId: string) => Promise<boolean>;
}

export function SupplierDeleteModal({
  open,
  supplier,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: SupplierDeleteModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-md"
      ariaLabel={supplier ? `Delete Supplier · ${supplier.code}` : "Delete Supplier"}
    >
      {supplier ? (
        <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between border-b border-line pb-3">
            <div>
              <p className="font-mono text-[11px] font-semibold text-danger-ink">{supplier.code}</p>
              <h2 className="font-display text-base font-semibold text-ink">
                Delete Supplier · {supplier.name}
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

            <p className="leading-relaxed text-muted">
              This supplier will be soft-deleted and hidden from the active directory. Existing
              Purchase Orders, GRNs, and Supplier Bills remain intact for audit and financial
              records.
            </p>
          </div>

          <div className="mt-5 flex justify-end gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onConfirm(supplier.id)}
              className="rounded-lg border border-danger-border bg-danger-soft px-4 py-2 text-xs font-semibold text-danger-ink transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Deleting..." : "Delete Supplier"}
            </button>
          </div>
        </div>
      ) : null}
    </ErpModal>
  );
}
