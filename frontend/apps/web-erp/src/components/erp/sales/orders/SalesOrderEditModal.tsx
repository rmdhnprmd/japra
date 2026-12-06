"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { useState } from "react";
import {
  SalesOrderPaymentTermsField,
  SalesOrderPricingSection,
  type SalesOrderPaymentTerms,
} from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import {
  formatSalesDraftItemsSummary,
  SalesDraftCustomerBranchStrip,
  SalesDraftLineItemsSection,
} from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
  areDraftSalesLinesEqual,
  serializeDraftSalesOrderLines,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";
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

export interface UpdateDraftSalesOrderPayload {
  payment_terms_type: SalesOrderPaymentTerms;
  has_special_discount: boolean;
  notes: string | null;
  lines: ReturnType<typeof serializeDraftSalesOrderLines>;
}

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
}

function hasDraftSalesOrderChanges(
  order: SalesOrderDto,
  paymentTermsType: SalesOrderPaymentTerms,
  effectiveSpecialDiscount: boolean,
  notes: string,
  lines: DraftSalesLineState[],
): boolean {
  const initialNotes = order.notes?.trim() ?? "";
  if (paymentTermsType !== order.payment_terms_type) return true;
  if (effectiveSpecialDiscount !== order.has_special_discount) return true;
  if (notes.trim() !== initialNotes) return true;
  return !areDraftSalesLinesEqual(lines, order.lines ?? []);
}

export function SalesOrderEditModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: SalesOrderEditModalProps) {
  const isOpen = open && Boolean(order);
  const [paymentTermsType, setPaymentTermsType] =
    useState<SalesOrderPaymentTerms>("CREDIT");
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    isOpen ? (order?.id ?? null) : null,
    order?.branch_id,
    order?.lines ?? null,
  );

  const [prevOrder, setPrevOrder] = useState<SalesOrderDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (order !== prevOrder || isOpen !== prevOpen) {
    setPrevOrder(order);
    setPrevOpen(isOpen);
    if (isOpen && order) {
      setPaymentTermsType(order.payment_terms_type);
      setHasSpecialDiscount(order.has_special_discount);
      setNotes(order.notes ?? "");
      setLocalError(null);
    }
  }

  const hasLineDiscount = edit.totals.discount > 0;
  const effectiveSpecialDiscount = hasSpecialDiscount || hasLineDiscount;

  const canSubmit =
    edit.lines.length > 0 &&
    edit.lines.every((l) => Boolean(l.product_id) && Number(l.qty) > 0);

  const isDirty = order
    ? hasDraftSalesOrderChanges(
        order,
        paymentTermsType,
        effectiveSpecialDiscount,
        notes,
        edit.lines,
      )
    : false;

  const itemsSummary = formatSalesDraftItemsSummary(
    edit.lines,
    edit.totals.totalQty,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!order || !isDirty) return;
    const lineError = edit.validateLines();
    if (lineError) {
      setLocalError(lineError);
      return;
    }
    setLocalError(null);

    const ok = await onSave(order.id, {
      payment_terms_type: paymentTermsType,
      has_special_discount: effectiveSpecialDiscount,
      notes: notes.trim() || null,
      lines: serializeDraftSalesOrderLines(edit.lines),
    });
    if (ok) {
      onClose();
    }
  }

  const displayError = localError ?? errorMessage;

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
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
                onChange={(terms) => {
                  setPaymentTermsType(terms);
                  if (localError) setLocalError(null);
                }}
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
