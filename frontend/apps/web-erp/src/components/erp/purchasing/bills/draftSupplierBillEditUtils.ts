import type { SupplierBillDto } from "@japra/api-contract";
import type { UpdateSupplierBillPayload } from "@/lib/workspace/workspaceClient";
import {
  areDraftBillLinesEqual,
  serializeDraftBillLines,
  type DraftBillLineState,
} from "./supplierBillLineUtils";

export interface DraftSupplierBillEditFields {
  supplierId: string;
  poId: string;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  dueDate: string;
  notes: string;
}

export function getInitialDueDate(bill: SupplierBillDto | null): string {
  return bill?.due_date ? bill.due_date.slice(0, 10) : "";
}

export function buildInitialDraftBillEditFields(
  bill: SupplierBillDto | null,
): DraftSupplierBillEditFields {
  return {
    supplierId: bill?.supplier_id ?? "",
    poId: bill?.purchase_order_id ?? "",
    vendorInvoiceNo: bill?.vendor_invoice_no ?? "",
    taxInvoiceNo: bill?.tax_invoice_no ?? "",
    dueDate: getInitialDueDate(bill),
    notes: bill?.notes ?? "",
  };
}

export function hasDraftSupplierBillChanges(
  bill: SupplierBillDto,
  fields: DraftSupplierBillEditFields,
  lines: DraftBillLineState[],
): boolean {
  if (fields.supplierId !== bill.supplier_id) return true;
  if (fields.poId !== (bill.purchase_order_id ?? "")) return true;
  if (fields.vendorInvoiceNo.trim() !== (bill.vendor_invoice_no?.trim() ?? "")) return true;
  if (fields.taxInvoiceNo.trim() !== (bill.tax_invoice_no?.trim() ?? "")) return true;
  if (fields.dueDate !== getInitialDueDate(bill)) return true;
  if (fields.notes.trim() !== (bill.notes?.trim() ?? "")) return true;
  return !areDraftBillLinesEqual(lines, bill.lines ?? []);
}

export function canSubmitDraftSupplierBill(
  fields: DraftSupplierBillEditFields,
  lines: DraftBillLineState[],
): boolean {
  return (
    Boolean(fields.supplierId) &&
    Boolean(fields.dueDate) &&
    lines.length > 0 &&
    lines.every((line) => Boolean(line.description.trim()) && (Number(line.qty) || 0) > 0)
  );
}

export function validateDraftSupplierBillEdit(
  fields: DraftSupplierBillEditFields,
  lines: DraftBillLineState[],
): string | null {
  if (!fields.supplierId) {
    return "Select a supplier first.";
  }
  if (!fields.dueDate) {
    return "Specify a due date.";
  }
  if (
    lines.length === 0 ||
    lines.some((line) => !line.description.trim() || (Number(line.qty) || 0) <= 0)
  ) {
    return "Enter a description and quantity greater than 0 on every bill line.";
  }
  return null;
}

export function buildUpdateSupplierBillPayload(
  fields: DraftSupplierBillEditFields,
  lines: DraftBillLineState[],
): UpdateSupplierBillPayload {
  return {
    supplier_id: fields.supplierId,
    purchase_order_id: fields.poId || null,
    vendor_invoice_no: fields.vendorInvoiceNo.trim() || null,
    tax_invoice_no: fields.taxInvoiceNo.trim() || null,
    due_date: fields.dueDate,
    notes: fields.notes.trim() || null,
    lines: serializeDraftBillLines(lines),
  };
}
