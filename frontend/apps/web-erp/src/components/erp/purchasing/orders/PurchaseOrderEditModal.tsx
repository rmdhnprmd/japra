"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import type { UpdatePurchaseOrderPayload } from "@/lib/workspace/workspaceClient";
import { PurchaseOrderEditContent } from "./PurchaseOrderEditContent";

interface PurchaseOrderEditModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  suppliers: SupplierDto[];
  products: ProductDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (poId: string, payload: UpdatePurchaseOrderPayload) => Promise<boolean>;
}

export function PurchaseOrderEditModal({
  open,
  order,
  suppliers,
  products,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSubmit,
}: PurchaseOrderEditModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-4xl"
      ariaLabel={order ? `Edit Draft PO · ${order.po_number}` : "Edit Draft Purchase Order"}
    >
      {order ? (
        <PurchaseOrderEditContent
          key={order.id}
          order={order}
          suppliers={suppliers}
          products={products}
          submitting={submitting}
          errorMessage={errorMessage}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </ErpModal>
  );
}
