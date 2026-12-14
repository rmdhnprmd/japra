"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import type { UpdatePurchaseOrderPayload } from "@/lib/workspace/workspaceClient";
import { PurchaseOrderEditContent } from "./PurchaseOrderEditContent";
import { useDraftPurchaseOrderEdit } from "./useDraftPurchaseOrderEdit";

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
  const edit = useDraftPurchaseOrderEdit({
    open,
    order,
    suppliers,
    products,
    onSubmit,
  });

  const displayError = edit.localError ?? errorMessage;

  return (
    <ErpSheetModal
      open={edit.isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Edit Draft Purchase Order"
      titleId="edit-purchase-order-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={order?.po_number}
          title="Purchase Order number is assigned upon creation"
        />
      }
      subtitle="Update vendor, expected delivery schedule, order lines, and receiving instructions."
      panelClassName="w-full max-w-4xl"
      errorMessage={displayError}
      onSubmit={edit.handleSubmit}
      submitting={submitting}
      submitDisabled={!edit.canSubmit || !edit.isDirty}
      submitLabel={submitting ? "Saving Draft..." : "Save Draft"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={edit.canSubmit}
          isDirty={edit.isDirty}
          incompleteLabel="Select a supplier and complete all line items before saving"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      {order ? (
        <PurchaseOrderEditContent
          order={order}
          suppliers={suppliers}
          products={products}
          supplierId={edit.supplierId}
          selectedSupplier={edit.selectedSupplier}
          deliveryDate={edit.deliveryDate}
          notes={edit.notes}
          lines={edit.lines}
          totals={edit.totals}
          itemsSummary={edit.itemsSummary}
          submitting={submitting}
          onSupplierChange={edit.setSupplierId}
          onDeliveryDateChange={edit.setDeliveryDate}
          onNotesChange={edit.setNotes}
          onAddLine={edit.addLine}
          onUpdateLine={edit.updateLine}
          onRemoveLine={edit.removeLine}
        />
      ) : null}
    </ErpSheetModal>
  );
}
