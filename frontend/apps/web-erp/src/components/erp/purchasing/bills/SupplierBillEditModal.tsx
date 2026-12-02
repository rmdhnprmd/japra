"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import { SupplierBillEditContent } from "./SupplierBillEditContent";

interface SupplierBillEditModalProps {
  open: boolean;
  bill: SupplierBillDto | null;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (billId: string, payload: UpdateSupplierBillPayload) => Promise<boolean>;
}

export function SupplierBillEditModal({
  open,
  bill,
  suppliers,
  orders,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSubmit,
}: SupplierBillEditModalProps) {
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-4xl"
      ariaLabel={bill ? `Edit Draft Bill · ${bill.bill_number}` : "Edit Draft Supplier Bill"}
    >
      {bill ? (
        <SupplierBillEditContent
          key={bill.id}
          bill={bill}
          suppliers={suppliers}
          orders={orders}
          submitting={submitting}
          errorMessage={errorMessage}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </ErpModal>
  );
}
