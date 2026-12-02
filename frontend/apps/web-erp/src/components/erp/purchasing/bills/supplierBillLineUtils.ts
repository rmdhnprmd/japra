import type { PurchaseOrderDto, SupplierBillDto } from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
  computeSimpleLineAmounts,
} from "@/components/erp/shared/line-items/lineItemUtils";

export interface DraftBillLineState {
  key: string;
  purchase_order_line_id?: string;
  product_id?: string;
  description: string;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export interface DraftBillTotals {
  subtotal: number;
  tax: number;
  total: number;
}

export function createEmptyBillLine(key: string): DraftBillLineState {
  return {
    key,
    description: "",
    qty: "1",
    unit_price: "0",
    tax_rate: "0.11",
  };
}

export function buildDraftBillLinesFromBill(bill: SupplierBillDto): DraftBillLineState[] {
  if (bill.lines.length === 0) {
    return [createEmptyBillLine("bill-line-1")];
  }
  return bill.lines.map((line, index) => ({
    key: line.id || `bill-line-${index + 1}`,
    purchase_order_line_id: line.purchase_order_line_id ?? undefined,
    product_id: line.product_id ?? undefined,
    description: line.description,
    qty: String(line.qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
}

export function buildDraftBillLinesFromPo(
  po: PurchaseOrderDto,
  allocateKey: () => string,
): DraftBillLineState[] {
  return po.lines.map((line) => ({
    key: allocateKey(),
    purchase_order_line_id: line.id,
    product_id: line.product_id,
    description: line.sku
      ? `${line.sku} — ${line.product_name ?? "Item"}`
      : line.product_name ?? "Purchase Order Item",
    qty: String(line.received_qty > 0 ? line.received_qty : line.ordered_qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate),
  }));
}

export function calculateDraftBillTotals(lines: DraftBillLineState[]): DraftBillTotals {
  return lines.reduce(
    (acc, line) => {
      const amounts = computeSimpleLineAmounts(line.qty, line.unit_price, line.tax_rate);
      return {
        subtotal: acc.subtotal + amounts.subtotal,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
      };
    },
    { subtotal: 0, tax: 0, total: 0 },
  );
}

export function serializeDraftBillLines(lines: DraftBillLineState[]) {
  return lines.map((line) => ({
    purchase_order_line_id: line.purchase_order_line_id,
    product_id: line.product_id,
    description: line.description.trim(),
    qty: Math.max(0.01, Number(line.qty) || 1),
    unit_price: clampNonNegative(line.unit_price),
    tax_rate: clampTaxRate(line.tax_rate),
  }));
}
