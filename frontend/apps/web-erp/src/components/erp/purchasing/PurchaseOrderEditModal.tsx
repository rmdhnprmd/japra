"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { formatIdr } from "@/lib/workspace/formatters";
import type { UpdatePurchaseOrderPayload } from "@/lib/workspace/workspaceClient";
import {
  buildDraftPoLinesFromOrder,
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  PurchaseOrderLineItemsEditor,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "./PurchaseOrderLineItemsEditor";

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
        <PurchaseOrderEditModalContent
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

function PurchaseOrderEditModalContent({
  order,
  suppliers,
  products,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: {
  order: PurchaseOrderDto;
  suppliers: SupplierDto[];
  products: ProductDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (poId: string, payload: UpdatePurchaseOrderPayload) => Promise<boolean>;
}) {
  const [supplierId, setSupplierId] = useState(order.supplier_id);
  const [deliveryDate, setDeliveryDate] = useState(
    order.expected_delivery_date ? order.expected_delivery_date.slice(0, 10) : "",
  );
  const [notes, setNotes] = useState(order.notes ?? "");
  const [lines, setLines] = useState<DraftPoLineState[]>(() =>
    buildDraftPoLinesFromOrder(order, products),
  );
  const [nextLineKey, setNextLineKey] = useState(order.lines.length + 1);

  const hasCurrentSupplierInDirectory = suppliers.some((s) => s.id === supplierId);
  const totals = calculateDraftPoTotals(lines);

  function addLine() {
    setLines((prev) => [
      ...prev,
      createEmptyDraftPoLine(`new-line-${nextLineKey}`, products, false, order.branch_id),
    ]);
    setNextLineKey((n) => n + 1);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supplierId || lines.some((l) => !l.product_id)) return;

    const payload: UpdatePurchaseOrderPayload = {
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || null,
      notes: notes.trim() || null,
      lines: serializeDraftPoLines(lines),
    };

    await onSubmit(order.id, payload);
  }

  return (
    <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
      <div className="flex items-start justify-between border-b border-line pb-3">
        <div>
          <p className="font-mono text-[11px] font-semibold text-accent">{order.po_number}</p>
          <h2 className="font-display text-base font-semibold text-ink">
            Edit Draft Purchase Order
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
        >
          Close
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
        {errorMessage ? (
          <div className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-danger-ink">
            {errorMessage}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-po-supplier" className="block font-medium text-ink">
              Supplier *
            </label>
            <select
              id="edit-po-supplier"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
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
            </select>
          </div>

          <div>
            <label htmlFor="edit-po-delivery-date" className="block font-medium text-ink">
              Expected Delivery Date
            </label>
            <input
              id="edit-po-delivery-date"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-po-notes" className="block font-medium text-ink">
              Notes
            </label>
            <input
              id="edit-po-notes"
              type="text"
              maxLength={500}
              placeholder="Optional instructions for supplier or warehouse"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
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
            onChangeLines={setLines}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3 py-2.5 font-mono text-[11px]">
          <span className="text-muted">
            Est. Subtotal {formatIdr(totals.subtotal)} + Tax {formatIdr(totals.tax)}
          </span>
          <span className="text-xs font-semibold text-ink">
            Est. Total {formatIdr(totals.total)}
          </span>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save Draft Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
