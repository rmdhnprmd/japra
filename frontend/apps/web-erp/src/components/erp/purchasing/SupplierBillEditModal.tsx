"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { formatIdr } from "@/lib/workspace/formatters";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "./purchaseOrderShareUtils";
import {
  buildDraftBillLinesFromBill,
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  serializeDraftBillLines,
  SupplierBillLineItemsEditor,
  type DraftBillLineState,
} from "./SupplierBillLineItemsEditor";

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
        <SupplierBillEditModalContent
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

function SupplierBillEditModalContent({
  bill,
  suppliers,
  orders,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: {
  bill: SupplierBillDto;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (billId: string, payload: UpdateSupplierBillPayload) => Promise<boolean>;
}) {
  const [supplierId, setSupplierId] = useState(bill.supplier_id);
  const [poId, setPoId] = useState(bill.purchase_order_id ?? "");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState(bill.vendor_invoice_no ?? "");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState(bill.tax_invoice_no ?? "");
  const [dueDate, setDueDate] = useState(bill.due_date ? bill.due_date.slice(0, 10) : "");
  const [notes, setNotes] = useState(bill.notes ?? "");
  const [lines, setLines] = useState<DraftBillLineState[]>(() => buildDraftBillLinesFromBill(bill));
  const [nextLineKey, setNextLineKey] = useState(bill.lines.length + 1);
  const [localError, setLocalError] = useState<string | null>(null);

  const branchOrders = orders.filter(
    (po) => po.branch_id === bill.branch_id && isPurchaseOrderApproved(po.status),
  );
  const selectedPo = branchOrders.find((po) => po.id === poId) ?? null;
  const hasCurrentSupplierInDirectory = suppliers.some((s) => s.id === supplierId);
  const hasCurrentPoInBranchList = !poId || branchOrders.some((po) => po.id === poId);
  const totals = calculateDraftBillTotals(lines);

  function addLine() {
    setLines((prev) => [...prev, createEmptyBillLine(`edit-bill-line-${nextLineKey}`)]);
    setNextLineKey((n) => n + 1);
  }

  function applyPoLines(po: PurchaseOrderDto) {
    if (po.lines.length === 0) return;
    const { lines: mapped, nextKey } = buildDraftBillLinesFromPo(po, nextLineKey);
    setLines(mapped);
    setNextLineKey(nextKey);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!supplierId) {
      setLocalError("Select a supplier first.");
      return;
    }
    if (!dueDate) {
      setLocalError("Specify a due date.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.description.trim() || (Number(l.qty) || 0) <= 0)) {
      setLocalError("Enter a description and quantity greater than 0 on every bill line.");
      return;
    }

    const payload: UpdateSupplierBillPayload = {
      supplier_id: supplierId,
      purchase_order_id: poId || null,
      vendor_invoice_no: vendorInvoiceNo.trim() || null,
      tax_invoice_no: taxInvoiceNo.trim() || null,
      due_date: dueDate,
      notes: notes.trim() || null,
      lines: serializeDraftBillLines(lines),
    };

    await onSubmit(bill.id, payload);
  }

  const displayedError = localError ?? errorMessage;

  return (
    <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
      <div className="flex items-start justify-between border-b border-line pb-3">
        <div>
          <p className="font-mono text-[11px] font-semibold text-accent">{bill.bill_number}</p>
          <h2 className="font-display text-base font-semibold text-ink">
            Edit Draft Supplier Bill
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
        {displayedError ? (
          <div className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-danger-ink">
            {displayedError}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-bill-supplier" className="block font-medium text-ink">
              Supplier *
            </label>
            <select
              id="edit-bill-supplier"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            >
              {!hasCurrentSupplierInDirectory && bill.supplier_id ? (
                <option value={bill.supplier_id}>
                  {bill.supplier_name ?? "Archived supplier"}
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
            <label htmlFor="edit-bill-due-date" className="block font-medium text-ink">
              Due Date *
            </label>
            <input
              id="edit-bill-due-date"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="edit-bill-po" className="block font-medium text-ink">
                Link Purchase Order (Optional)
              </label>
              {selectedPo && selectedPo.lines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => applyPoLines(selectedPo)}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Copy items from PO
                </button>
              ) : null}
            </div>
            <select
              id="edit-bill-po"
              value={poId}
              onChange={(e) => setPoId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            >
              <option value="">No PO / Non-PO Expense...</option>
              {!hasCurrentPoInBranchList && bill.purchase_order_id ? (
                <option value={bill.purchase_order_id}>
                  {bill.po_number ?? "Linked PO"}
                </option>
              ) : null}
              {branchOrders.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.po_number} — {po.supplier_name ?? "Supplier"} ({po.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="edit-bill-vendor-inv" className="block font-medium text-ink">
              Vendor Invoice No.
            </label>
            <input
              id="edit-bill-vendor-inv"
              type="text"
              maxLength={100}
              placeholder="e.g., INV/SUP/2026/088"
              value={vendorInvoiceNo}
              onChange={(e) => setVendorInvoiceNo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>

          <div>
            <label htmlFor="edit-bill-tax-inv" className="block font-medium text-ink">
              Tax Invoice (Faktur Pajak) No. (Optional)
            </label>
            <input
              id="edit-bill-tax-inv"
              type="text"
              maxLength={100}
              placeholder="e.g., 010.005-26.12345678"
              value={taxInvoiceNo}
              onChange={(e) => setTaxInvoiceNo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-bill-notes" className="block font-medium text-ink">
              Notes / Verification Remarks
            </label>
            <input
              id="edit-bill-notes"
              type="text"
              maxLength={500}
              placeholder="Additional notes for Finance / 3-way match..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
        </div>

        <div className="border-t border-line pt-3">
          <SupplierBillLineItemsEditor
            lines={lines}
            submitting={submitting}
            idPrefix="edit-bill"
            onAddLine={addLine}
            onChangeLines={setLines}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3 py-2.5 font-mono text-[11px]">
          <span className="text-muted">
            Subtotal {formatIdr(totals.subtotal)} + Est. Tax {formatIdr(totals.tax)}
          </span>
          <span className="text-xs font-semibold text-ink">
            Grand Total {formatIdr(totals.total)}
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
