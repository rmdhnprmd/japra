"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { useState } from "react";
import { SalesLineItemsEditor } from "@/components/erp/sales/shared/SalesLineItemsEditor";
import { SalesTotalsBreakdown } from "@/components/erp/sales/shared/SalesTotalsBreakdown";
import { serializeDraftSalesOrderLines } from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

export interface UpdateDraftSalesOrderPayload {
  payment_terms_type: "CASH" | "CREDIT";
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

export function SalesOrderEditModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: SalesOrderEditModalProps) {
  const [paymentTermsType, setPaymentTermsType] = useState<"CASH" | "CREDIT">("CREDIT");
  const [hasSpecialDiscount, setHasSpecialDiscount] = useState(false);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    order?.id ?? null,
    order?.branch_id,
    order?.lines ?? null,
  );

  const [prevOrder, setPrevOrder] = useState<SalesOrderDto | null>(null);

  if (order !== prevOrder) {
    setPrevOrder(order);
    if (order) {
      setPaymentTermsType(order.payment_terms_type);
      setHasSpecialDiscount(order.has_special_discount);
      setNotes(order.notes ?? "");
      setLocalError(null);
    }
  }

  const effectiveSpecialDiscount = hasSpecialDiscount || edit.totals.discount > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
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
    <ErpModal
      open={open && Boolean(order)}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-sales-order-modal-title"
      panelClassName="w-full max-w-4xl"
    >
      <ErpModalFrame
        title={`Edit Draft Sales Order ${order?.so_number ?? ""}`.trim()}
        titleId="edit-sales-order-modal-title"
        subtitle={
          <>
            {order?.customer_name ?? "Customer"}
            {order?.branch_name ? ` · ${order.branch_name}` : ""}
          </>
        }
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <ErpModalError message={displayError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <ErpFormField htmlFor="edit-so-payment-terms" label="Payment Terms">
                <ErpSelect
                  id="edit-so-payment-terms"
                  value={paymentTermsType}
                  onChange={(e) =>
                    setPaymentTermsType(e.target.value === "CASH" ? "CASH" : "CREDIT")
                  }
                >
                  <option value="CREDIT">Credit (AR / Approval Flow)</option>
                  <option value="CASH">Cash (Immediate Confirmation)</option>
                </ErpSelect>
              </ErpFormField>

              <ErpCheckboxField
                checked={effectiveSpecialDiscount}
                disabled={edit.totals.discount > 0}
                onChange={(e) => setHasSpecialDiscount(e.target.checked)}
                label="Requires special discount approval"
              />
            </div>

            <ErpFormField htmlFor="edit-so-notes" label="Notes">
              <ErpTextarea
                id="edit-so-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional delivery or payment notes..."
              />
            </ErpFormField>
          </div>

          {edit.loadingProducts ? (
            <ErpStatusBox message="Loading branch product catalog..." />
          ) : (
            <SalesLineItemsEditor
              idPrefix="edit-so"
              title="Order Items"
              lines={edit.lines}
              products={edit.products}
              branchId={order?.branch_id}
              submitting={submitting}
              onAddLine={edit.addLine}
              onUpdateLine={edit.updateLine}
              onRemoveLine={edit.removeLine}
            />
          )}

          <div className="border-t border-line/70 pt-4">
            <SalesTotalsBreakdown totals={edit.totals} />
          </div>

          <ErpModalFooter
            onCancel={onClose}
            submitting={submitting}
            submitDisabled={edit.loadingProducts}
            submitLabel={submitting ? "Saving..." : "Save Draft"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
