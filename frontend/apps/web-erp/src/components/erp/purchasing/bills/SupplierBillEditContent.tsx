"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModalTotalsBar } from "@/components/erp/shared/documents/ErpDocumentSummary";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";
import { SupplierBillLineItemsEditor } from "./SupplierBillLineItemsEditor";
import {
  buildDraftBillLinesFromBill,
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  serializeDraftBillLines,
  type DraftBillLineState,
} from "./supplierBillLineUtils";
import { SupplierBillFormFields } from "./SupplierBillFormFields";

interface SupplierBillEditContentProps {
  bill: SupplierBillDto;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (billId: string, payload: UpdateSupplierBillPayload) => Promise<boolean>;
}

export function SupplierBillEditContent({
  bill,
  suppliers,
  orders,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: SupplierBillEditContentProps) {
  const [supplierId, setSupplierId] = useState(bill.supplier_id);
  const [poId, setPoId] = useState(bill.purchase_order_id ?? "");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState(bill.vendor_invoice_no ?? "");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState(bill.tax_invoice_no ?? "");
  const [dueDate, setDueDate] = useState(bill.due_date ? bill.due_date.slice(0, 10) : "");
  const [notes, setNotes] = useState(bill.notes ?? "");
  const { lines, allocateKey, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftBillLineState>({
      createInitialLines: () => buildDraftBillLinesFromBill(bill),
      createLine: createEmptyBillLine,
      keyPrefix: "edit-bill-line",
      initialKeyCounter: bill.lines.length + 1,
    });
  const [localError, setLocalError] = useState<string | null>(null);

  const branchOrders = orders.filter(
    (po) => po.branch_id === bill.branch_id && isPurchaseOrderApproved(po.status),
  );
  const selectedPo = branchOrders.find((po) => po.id === poId) ?? null;
  const hasCurrentSupplierInDirectory = suppliers.some((s) => s.id === supplierId);
  const hasCurrentPoInBranchList = !poId || branchOrders.some((po) => po.id === poId);
  const totals = calculateDraftBillTotals(lines);

  function applyPoLines(po: PurchaseOrderDto) {
    if (po.lines.length === 0) return;
    replaceLines(buildDraftBillLinesFromPo(po, allocateKey));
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

    await onSubmit(bill.id, {
      supplier_id: supplierId,
      purchase_order_id: poId || null,
      vendor_invoice_no: vendorInvoiceNo.trim() || null,
      tax_invoice_no: taxInvoiceNo.trim() || null,
      due_date: dueDate,
      notes: notes.trim() || null,
      lines: serializeDraftBillLines(lines),
    });
  }

  const displayedError = localError ?? errorMessage;

  return (
    <ErpModalFrame
      eyebrow={bill.bill_number}
      title="Edit Draft Supplier Bill"
      onClose={onClose}
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
        <ErpModalError message={displayedError} />

        <SupplierBillFormFields
          mode="edit"
          idPrefix="edit-bill"
          suppliers={suppliers}
          orders={branchOrders}
          selectedPo={selectedPo}
          archivedSupplierFallback={
            !hasCurrentSupplierInDirectory && bill.supplier_id
              ? {
                  id: bill.supplier_id,
                  label: bill.supplier_name ?? "Archived supplier",
                }
              : null
          }
          archivedPoFallback={
            !hasCurrentPoInBranchList && bill.purchase_order_id
              ? {
                  id: bill.purchase_order_id,
                  label: bill.po_number ?? "Linked PO",
                }
              : null
          }
          supplierId={supplierId}
          dueDate={dueDate}
          poId={poId}
          vendorInvoiceNo={vendorInvoiceNo}
          taxInvoiceNo={taxInvoiceNo}
          notes={notes}
          onSupplierChange={setSupplierId}
          onDueDateChange={setDueDate}
          onPoChange={setPoId}
          onApplyPoLines={applyPoLines}
          onVendorInvoiceNoChange={setVendorInvoiceNo}
          onTaxInvoiceNoChange={setTaxInvoiceNo}
          onNotesChange={setNotes}
        />

        <div className="border-t border-line pt-3">
          <SupplierBillLineItemsEditor
            lines={lines}
            submitting={submitting}
            idPrefix="edit-bill"
            onAddLine={addLine}
            onUpdateLine={updateLine}
            onRemoveLine={removeLine}
          />
        </div>

        <ErpModalTotalsBar
          subtotal={totals.subtotal}
          tax={totals.tax}
          total={totals.total}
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
