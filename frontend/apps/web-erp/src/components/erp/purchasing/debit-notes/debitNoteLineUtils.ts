import type { DebitNoteLineDto, SupplierBillDto } from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
  computeSimpleLineAmounts,
} from "@/components/erp/shared/line-items/lineItemUtils";
import type { DebitNoteLinePayload } from "@/lib/workspace/client/purchasing/debitNotes";

export interface DraftDebitNoteLineState {
  key: string;
  product_id?: string;
  supplier_bill_line_id?: string;
  description: string;
  uom: string;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export interface DraftDebitNoteTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  totalQty: number;
}

export function createEmptyDebitNoteLine(key: string): DraftDebitNoteLineState {
  return {
    key,
    description: "",
    uom: "",
    qty: "1",
    unit_price: "0",
    tax_rate: "0.11",
  };
}

export function mapBillLinesToDebitNoteLines(
  bill: SupplierBillDto,
  allocateKey: () => string,
): DraftDebitNoteLineState[] {
  if (bill.lines.length === 0) {
    return [createEmptyDebitNoteLine(allocateKey())];
  }
  return bill.lines.map((line) => ({
    key: allocateKey(),
    product_id: line.product_id ?? undefined,
    supplier_bill_line_id: line.id,
    description: line.description,
    uom: "",
    qty: String(line.qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
}

export function mapDtoLinesToDraftDebitNoteLines(
  lines: ReadonlyArray<DebitNoteLineDto>,
): DraftDebitNoteLineState[] {
  if (lines.length === 0) {
    return [createEmptyDebitNoteLine("dn-edit-1")];
  }
  return lines.map((line, index) => ({
    key: line.id || `dn-edit-${index + 1}`,
    product_id: line.product_id ?? undefined,
    supplier_bill_line_id: line.supplier_bill_line_id ?? undefined,
    description: line.description,
    uom: line.uom ?? "",
    qty: String(line.qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
}

export function calculateDraftDebitNoteTotals(
  lines: ReadonlyArray<DraftDebitNoteLineState>,
): DraftDebitNoteTotals {
  return lines.reduce<DraftDebitNoteTotals>(
    (acc, line) => {
      const amounts = computeSimpleLineAmounts(
        line.qty,
        line.unit_price,
        line.tax_rate,
      );
      return {
        subtotal: acc.subtotal + amounts.subtotal,
        discount: 0,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
        totalQty: acc.totalQty + (Number(line.qty) || 0),
      };
    },
    { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function validateDebitNoteDraftLines(
  lines: ReadonlyArray<DraftDebitNoteLineState>,
  returnType: "PHYSICAL_RETURN" | "PRICE_ADJUSTMENT",
): string | null {
  if (lines.length === 0) {
    return "Add at least one Debit Note line item.";
  }
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.description.trim()) {
      return `Line #${i + 1}: enter a description.`;
    }
    if (returnType === "PHYSICAL_RETURN" && !line.product_id) {
      return `Line #${i + 1}: select a Product/SKU for a Physical Return.`;
    }
    const qty = Number(line.qty);
    if (Number.isNaN(qty) || qty <= 0) {
      return `Line #${i + 1}: quantity must be greater than 0.`;
    }
    const price = Number(line.unit_price);
    if (Number.isNaN(price) || price <= 0) {
      return `Line #${i + 1}: unit price must be greater than 0.`;
    }
  }
  return null;
}

export function buildCreateDebitNoteValidationError({
  effectiveBranchId,
  supplierId,
  reason,
  lines,
  returnType,
}: {
  effectiveBranchId: string;
  supplierId: string;
  reason: string;
  lines: ReadonlyArray<DraftDebitNoteLineState>;
  returnType: "PHYSICAL_RETURN" | "PRICE_ADJUSTMENT";
}): string | null {
  if (!effectiveBranchId) return "Select a branch before creating a Debit Note.";
  if (!supplierId) return "Select a supplier first.";
  if (!reason.trim()) return "Enter a return or price adjustment reason.";
  return validateDebitNoteDraftLines(lines, returnType);
}

export function isBlankDebitNoteDraftLineList(
  lines: ReadonlyArray<DraftDebitNoteLineState>,
): boolean {
  return (
    lines.length === 1 &&
    !lines[0].description.trim() &&
    !lines[0].product_id &&
    Number(lines[0].unit_price) <= 0
  );
}

export function serializeDraftDebitNoteLines(
  lines: ReadonlyArray<DraftDebitNoteLineState>,
): DebitNoteLinePayload[] {
  return lines.map((line) => ({
    product_id: line.product_id || null,
    supplier_bill_line_id: line.supplier_bill_line_id || null,
    description: line.description.trim(),
    uom: line.uom.trim() || null,
    qty: clampNonNegative(line.qty),
    unit_price: clampNonNegative(line.unit_price),
    tax_rate: clampTaxRate(line.tax_rate),
  }));
}

export function areDraftDebitNoteLinesEqual(
  current: ReadonlyArray<DraftDebitNoteLineState>,
  original: ReadonlyArray<DebitNoteLineDto>,
): boolean {
  if (current.length !== original.length) return false;
  return current.every((line, index) => {
    const orig = original[index];
    if (!orig) return false;
    return (
      (line.product_id ?? "") === (orig.product_id ?? "") &&
      (line.supplier_bill_line_id ?? "") === (orig.supplier_bill_line_id ?? "") &&
      line.description.trim() === orig.description.trim() &&
      line.uom.trim() === (orig.uom ?? "").trim() &&
      clampNonNegative(line.qty) === orig.qty &&
      clampNonNegative(line.unit_price) === orig.unit_price &&
      Math.abs(clampTaxRate(line.tax_rate) - orig.tax_rate) < 1e-6
    );
  });
}
