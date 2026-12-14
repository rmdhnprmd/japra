"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import type { RefObject } from "react";
import {
  SalesOrderPaymentTermsField,
  SalesOrderPricingSection,
} from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import {
  type UpdateDraftSalesOrderPayload,
  useSalesOrderEditModalState,
} from "@/components/erp/sales/orders/useSalesOrderEditModalState";
import {
  SalesDraftCustomerBranchStrip,
  SalesDraftLineItemsSection,
} from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetTotalsSummary,
} from "@/components/erp/shared/overlays/ErpSheetModal";

export type { UpdateDraftSalesOrderPayload };

interface SalesOrderEditModalProps {
  open: boolean;
  order: SalesOrderDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (
    soId: string,
    payload: UpdateDraftSalesOrderPayload,
  ) => Promise<boolean>;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function SalesOrderEditModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
  returnFocusRef,
}: SalesOrderEditModalProps) {
  const {
    isOpen,
    edit,
    paymentTermsType,
    hasSpecialDiscount,
    setHasSpecialDiscount,
    notes,
    setNotes,
    hasLineDiscount,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError,
    handlePaymentTermsChange,
    handleSubmit,
  } = useSalesOrderEditModalState({
    open,
    order,
    errorMessage,
    onSave,
    onClose,
  });

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title="Edit Draft Sales Order"
      titleId="edit-sales-order-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={order?.so_number}
          title="Sales Order number is assigned upon creation"
        />
      }
      subtitle="Update payment terms, order lines, pricing exceptions, and delivery instructions."
      panelClassName="w-full max-w-4xl"
      errorMessage={displayError}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={edit.loadingProducts || !canSubmit || !isDirty}
      submitLabel={submitting ? "Saving Draft..." : "Save Draft"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isDirty}
          incompleteLabel="Complete all order line items before saving"
          dirtyLabel="Unsaved draft changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Customer & Payment Terms"
          description="Customer and fulfilling branch are fixed on draft orders; adjust payment terms below."
          className="py-6"
        >
          <SalesDraftCustomerBranchStrip
            customerName={order?.customer_name}
            customerAvatarDataUrl={order?.customer_avatar_data_url}
            branchName={order?.branch_name}
            branchLabel="Fulfilling Branch"
          />

          <div className="mt-5 border-t border-line/70 pt-5">
            <div className="sm:max-w-md">
              <SalesOrderPaymentTermsField
                idPrefix="edit-so"
                value={paymentTermsType}
                onChange={handlePaymentTermsChange}
                disabled={submitting}
              />
            </div>
          </div>
        </ErpSplitFormSection>

        <SalesDraftLineItemsSection
          idPrefix="edit-so"
          title="Order Items"
          description="Update SKUs, quantities, UoM, unit prices, discounts, and PPN rates."
          loadingProducts={edit.loadingProducts}
          lines={edit.lines}
          products={edit.products}
          branchId={order?.branch_id}
          submitting={submitting}
          onAddLine={edit.addLine}
          onUpdateLine={edit.updateLine}
          onRemoveLine={edit.removeLine}
        />

        <SalesOrderPricingSection
          idPrefix="edit-so"
          hasSpecialDiscount={hasSpecialDiscount}
          hasLineDiscount={hasLineDiscount}
          onSpecialDiscountChange={setHasSpecialDiscount}
          disabled={submitting}
          className="py-6"
        />

        <ErpSplitNotesSection
          id="edit-so-notes"
          title="Notes & Delivery Instructions"
          description="Optional. Printed on the Sales Order and visible to the warehouse."
          label="Instructions"
          placeholder="e.g., Ship available stock first; quote customer PO #4471 on the delivery note."
          value={notes}
          onChange={setNotes}
          disabled={submitting}
          className="py-6"
        />

        <ErpSheetTotalsSummary
          subtotal={edit.totals.subtotal}
          discount={edit.totals.discount}
          tax={edit.totals.tax}
          total={edit.totals.total}
          itemsSummary={itemsSummary}
        />
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
