"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import {
  ErpDraftCancelModal,
  type ErpDraftCancelSummary,
} from "@/components/erp/shared/documents/ErpDraftCancelModal";

export function buildPurchaseOrderCancelSummary(
  order: PurchaseOrderDto | null | undefined,
): ErpDraftCancelSummary | null {
  if (!order) return null;
  return {
    id: order.id,
    documentNumber: order.po_number,
    documentLabel: "Purchase Order",
    shortLabel: "PO",
    partyName: order.supplier_name?.trim() || "Supplier",
    branchName: order.branch_name?.trim() || "Branch",
    lineCount: order.lines.length,
    totalAmount: order.total_amount,
    lockDescription: "locked from editing or approval submission",
  };
}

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
    <ErpDraftCancelModal
      open={open}
      summary={buildPurchaseOrderCancelSummary(order)}
      titleId="purchase-order-cancel-modal-title"
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      onConfirm={onConfirm}
    />
  );
}
