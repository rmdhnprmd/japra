"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatIdr } from "@/lib/workspace/formatters";

interface PurchaseOrderCloseConfirmModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (poId: string) => Promise<boolean>;
}

export function PurchaseOrderCloseConfirmModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: PurchaseOrderCloseConfirmModalProps) {
  return (
    <ErpSheetConfirmModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="purchase-order-close-modal-title"
      subtitle="Close Purchase Order"
      code={order?.po_number}
      title={order ? `Close ${order.po_number}?` : "Close Purchase Order?"}
      errorMessage={errorMessage}
      submitting={submitting}
      confirmLabel="Close Purchase Order"
      confirmVariant="warning"
      onConfirm={() => {
        if (order) {
          void onConfirm(order.id);
        }
      }}
    >
      <div className="space-y-3 text-xs">
        <p className="leading-relaxed text-muted">
          Closing this Purchase Order marks it complete so no additional Goods Received Notes can be
          recorded against remaining open quantities.
        </p>
        {order ? (
          <div className="rounded-xl border border-line bg-surface-2/60 p-3">
            <p className="font-semibold text-ink">{order.po_number}</p>
            <p className="mt-0.5 text-muted">
              {order.supplier_name ?? "Supplier"} · {formatIdr(order.total_amount)}
            </p>
          </div>
        ) : null}
      </div>
    </ErpSheetConfirmModal>
  );
}
