"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import { SupplierBillEditContent } from "./SupplierBillEditContent";
import { useDraftSupplierBillEdit } from "./useDraftSupplierBillEdit";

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
  const edit = useDraftSupplierBillEdit({
    open,
    bill,
    suppliers,
    orders,
    onSubmit,
  });

  const displayError = edit.localError ?? errorMessage;

  return (
    <ErpSheetModal
      open={edit.isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Edit Draft Supplier Bill"
      titleId="edit-supplier-bill-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={bill?.bill_number}
          title="Supplier Bill number is assigned upon creation"
        />
      }
      subtitle="Update vendor, due date, Purchase Order link, invoice numbers, and bill line items."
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
          incompleteLabel="Select a supplier, due date, and complete all bill lines before saving"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      {bill ? (
        <SupplierBillEditContent
          bill={bill}
          suppliers={suppliers}
          branchOrders={edit.branchOrders}
          supplierId={edit.supplierId}
          selectedSupplier={edit.selectedSupplier}
          poId={edit.poId}
          selectedPo={edit.selectedPo}
          vendorInvoiceNo={edit.vendorInvoiceNo}
          taxInvoiceNo={edit.taxInvoiceNo}
          dueDate={edit.dueDate}
          notes={edit.notes}
          lines={edit.lines}
          totals={edit.totals}
          itemsSummary={edit.itemsSummary}
          submitting={submitting}
          onSupplierChange={edit.setSupplierId}
          onPoChange={edit.setPoId}
          onApplyPoLines={edit.applyPoLines}
          onVendorInvoiceNoChange={edit.setVendorInvoiceNo}
          onTaxInvoiceNoChange={edit.setTaxInvoiceNo}
          onDueDateChange={edit.setDueDate}
          onNotesChange={edit.setNotes}
          onAddLine={edit.addLine}
          onUpdateLine={edit.updateLine}
          onRemoveLine={edit.removeLine}
        />
      ) : null}
    </ErpSheetModal>
  );
}
