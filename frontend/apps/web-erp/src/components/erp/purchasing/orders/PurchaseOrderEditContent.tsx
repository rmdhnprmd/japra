"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState, type FormEvent } from "react";
import { ErpModalTotalsBar } from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpFormField, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { UpdatePurchaseOrderPayload } from "@/lib/workspace/workspaceClient";
import { PurchaseOrderLineItemsEditor } from "./PurchaseOrderLineItemsEditor";
import {
  buildDraftPoLinesFromOrder,
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "./purchaseOrderLineUtils";

interface PurchaseOrderEditContentProps {
  order: PurchaseOrderDto;
  suppliers: SupplierDto[];
  products: ProductDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (poId: string, payload: UpdatePurchaseOrderPayload) => Promise<boolean>;
}

export function PurchaseOrderEditContent({
  order,
  suppliers,
  products,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: PurchaseOrderEditContentProps) {
  const [supplierId, setSupplierId] = useState(order.supplier_id);
  const [deliveryDate, setDeliveryDate] = useState(
    order.expected_delivery_date ? order.expected_delivery_date.slice(0, 10) : "",
  );
  const [notes, setNotes] = useState(order.notes ?? "");
  const createLine = useCallback(
    (key: string) => createEmptyDraftPoLine(key, products, false, order.branch_id),
    [order.branch_id, products],
  );
  const { lines, addLine, updateLine, removeLine } =
    useErpDraftLines<DraftPoLineState>({
      createInitialLines: () => buildDraftPoLinesFromOrder(order, products),
      createLine,
      keyPrefix: "new-line",
      initialKeyCounter: order.lines.length + 1,
    });
  const [localError, setLocalError] = useState<string | null>(null);

  const hasCurrentSupplierInDirectory = suppliers.some((s) => s.id === supplierId);
  const totals = calculateDraftPoTotals(lines);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!supplierId) {
      setLocalError("Select a supplier first.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      setLocalError("Select a SKU on every purchase order line.");
      return;
    }

    const payload: UpdatePurchaseOrderPayload = {
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || null,
      notes: notes.trim() || null,
      lines: serializeDraftPoLines(lines),
    };

    await onSubmit(order.id, payload);
  }

  const displayedError = localError ?? errorMessage;

  return (
    <ErpModalFrame
      eyebrow={order.po_number}
      title="Edit Draft Purchase Order"
      onClose={onClose}
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
        <ErpModalError message={displayedError} />

        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor="edit-po-supplier" label="Supplier" required>
            <ErpSelect
              id="edit-po-supplier"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              {!hasCurrentSupplierInDirectory && order.supplier_id ? (
                <option value={order.supplier_id}>
                  {order.supplier_code ? `${order.supplier_code} — ` : ""}
                  {order.supplier_name ?? "Archived supplier"}
                </option>
              ) : null}
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="edit-po-delivery-date" label="Expected Delivery Date">
            <ErpInput
              id="edit-po-delivery-date"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="edit-po-notes" label="Notes" className="sm:col-span-2">
            <ErpInput
              id="edit-po-notes"
              type="text"
              maxLength={500}
              placeholder="Optional instructions for supplier or warehouse"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </ErpFormField>
        </div>

        <div className="border-t border-line pt-3">
          <PurchaseOrderLineItemsEditor
            lines={lines}
            products={products}
            branchId={order.branch_id}
            submitting={submitting}
            idPrefix="edit-po"
            showLineNotes={false}
            onAddLine={addLine}
            onUpdateLine={updateLine}
            onRemoveLine={removeLine}
          />
        </div>

        <ErpModalTotalsBar
          subtotal={totals.subtotal}
          tax={totals.tax}
          total={totals.total}
          subtotalLabel="Est. Subtotal"
          taxLabel="Tax"
          totalLabel="Est. Total"
        />

        <ErpModalFooter
          onCancel={onClose}
          submitting={submitting}
          submitLabel={submitting ? "Saving..." : "Save Draft Changes"}
        />
      </form>
    </ErpModalFrame>
  );
}
