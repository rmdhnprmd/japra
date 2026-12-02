import {
  serializeDraftBillLines,
  type DraftBillLineState,
} from "./supplierBillLineUtils";

export function defaultSupplierBillDueDate(days = 30): string {
  return new Date(Date.now() + Math.max(0, days) * 86400000).toISOString().slice(0, 10);
}

export function isUntouchedSingleBillLine(lines: readonly DraftBillLineState[]): boolean {
  return (
    lines.length === 1 &&
    !lines[0].description.trim() &&
    Number(lines[0].unit_price) === 0
  );
}

export function validateAndBuildSupplierBillPayload(input: {
  effectiveBranchId: string;
  supplierId: string;
  poId: string;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  dueDate: string;
  notes: string;
  lines: DraftBillLineState[];
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        branch_id: string;
        supplier_id: string;
        purchase_order_id?: string;
        vendor_invoice_no?: string;
        tax_invoice_no?: string;
        due_date: string;
        notes?: string;
        lines: ReturnType<typeof serializeDraftBillLines>;
      };
    } {
  if (!input.effectiveBranchId) {
    return {
      ok: false,
      error: "Select a target branch before creating a supplier bill.",
    };
  }
  if (!input.supplierId) {
    return { ok: false, error: "Select a supplier first." };
  }
  if (!input.dueDate) {
    return { ok: false, error: "Specify a due date." };
  }
  if (
    input.lines.length === 0 ||
    input.lines.some((l) => !l.description.trim() || (Number(l.qty) || 0) <= 0)
  ) {
    return {
      ok: false,
      error: "Enter a description and quantity greater than 0 on every bill line.",
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: input.effectiveBranchId,
      supplier_id: input.supplierId,
      purchase_order_id: input.poId || undefined,
      vendor_invoice_no: input.vendorInvoiceNo.trim() || undefined,
      tax_invoice_no: input.taxInvoiceNo.trim() || undefined,
      due_date: input.dueDate,
      notes: input.notes.trim() || undefined,
      lines: serializeDraftBillLines(input.lines),
    },
  };
}
