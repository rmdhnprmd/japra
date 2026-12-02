"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpModalFrame";
import { formatIdr } from "@/lib/workspace/formatters";

interface PurchaseOrderCancelModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (poId: string) => Promise<boolean>;
}

export function PurchaseOrderCancelModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: PurchaseOrderCancelModalProps) {
  return (
    <ErpConfirmModal
      open={open && Boolean(order)}
      onClose={onClose}
      onExited={onExited}
      ariaLabel={order ? `Cancel Draft PO · ${order.po_number}` : "Cancel Draft Purchase Order"}
      eyebrow={order?.po_number}
      title="Cancel Draft Purchase Order"
      errorMessage={errorMessage}
      submitting={submitting}
      cancelLabel="Keep Draft"
      confirmLabel={submitting ? "Cancelling..." : "Cancel Draft PO"}
      onConfirm={() => {
        if (order) void onConfirm(order.id);
      }}
    >
      {order ? (
        <>
          <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
            <p className="font-medium text-ink">
              {order.supplier_name ?? "Supplier"} · {order.branch_name ?? "Branch"}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              {order.lines.length} item(s) · Total {formatIdr(order.total_amount)}
            </p>
          </div>

          <p className="leading-relaxed text-muted">
            This draft PO will be marked{" "}
            <span className="font-mono font-semibold text-danger-ink">CANCELLED</span> and locked
            from editing or approval submission. Its PO number stays preserved in the audit trail.
          </p>
        </>
      ) : null}
    </ErpConfirmModal>
  );
}
