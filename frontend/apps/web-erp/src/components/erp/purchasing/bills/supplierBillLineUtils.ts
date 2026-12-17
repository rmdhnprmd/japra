import type {
  PurchaseOrderDto,
  SupplierBillDto,
  SupplierBillLineDto,
} from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
  computeSimpleLineAmounts,
} from "@/components/erp/shared/line-items/lineItemUtils";

export type SupplierBillLineCategory = "INVENTORY" | "EXPENSE" | "ASSET_CAPEX";

export interface DraftBillLineState {
  key: string;
  purchase_order_line_id?: string;
  product_id?: string;
  project_id?: string;
  line_category: SupplierBillLineCategory;
  is_asset_capex: boolean;
  capex_asset_coa_code: string;
  description: string;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export interface DraftBillTotals {
  subtotal: number;
  tax: number;
  total: number;
  totalQty: number;
}

export function createEmptyBillLine(key: string): DraftBillLineState {
  return {
    key,
    project_id: "",
    line_category: "INVENTORY",
    is_asset_capex: false,
    capex_asset_coa_code: "1501",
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
  return bill.lines.map((line, index) => {
    const isCapex = Boolean(line.is_asset_capex || line.line_category === "ASSET_CAPEX");
    const lineCategory: SupplierBillLineCategory = isCapex
      ? "ASSET_CAPEX"
      : line.line_category === "EXPENSE"
        ? "EXPENSE"
        : "INVENTORY";
    return {
      key: line.id || `bill-line-${index + 1}`,
      purchase_order_line_id: line.purchase_order_line_id ?? undefined,
      product_id: line.product_id ?? undefined,
      project_id: line.project_id ?? "",
      line_category: lineCategory,
      is_asset_capex: isCapex,
      capex_asset_coa_code: line.capex_asset_coa_code ?? "1501",
      description: line.description,
      qty: String(line.qty),
      unit_price: String(line.unit_price),
      tax_rate: String(line.tax_rate),
    };
  });
}

export function buildDraftBillLinesFromPo(
  po: PurchaseOrderDto,
  allocateKey: () => string,
): DraftBillLineState[] {
  return po.lines.map((line) => {
    const isCapex = Boolean(line.is_asset_capex || line.line_category === "ASSET_CAPEX");
    const lineCategory: SupplierBillLineCategory = isCapex
      ? "ASSET_CAPEX"
      : line.line_category === "EXPENSE"
        ? "EXPENSE"
        : "INVENTORY";
    return {
      key: allocateKey(),
      purchase_order_line_id: line.id,
      product_id: line.product_id,
      project_id: line.project_id ?? "",
      line_category: lineCategory,
      is_asset_capex: isCapex,
      capex_asset_coa_code: line.capex_asset_coa_code ?? "1501",
      description: line.sku
        ? `${line.sku} — ${line.product_name ?? "Item"}`
        : line.product_name ?? "Purchase Order Item",
      qty: String(line.received_qty > 0 ? line.received_qty : line.ordered_qty),
      unit_price: String(line.unit_price),
      tax_rate: String(line.tax_rate),
    };
  });
}

export function calculateDraftBillTotals(lines: DraftBillLineState[]): DraftBillTotals {
  return lines.reduce(
    (acc, line) => {
      const amounts = computeSimpleLineAmounts(line.qty, line.unit_price, line.tax_rate);
      return {
        subtotal: acc.subtotal + amounts.subtotal,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
        totalQty: acc.totalQty + (Number(line.qty) || 0),
      };
    },
    { subtotal: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function serializeDraftBillLines(lines: DraftBillLineState[]) {
  return lines.map((line) => ({
    purchase_order_line_id: line.purchase_order_line_id,
    product_id: line.product_id,
    project_id: line.project_id?.trim() || undefined,
    line_category: line.line_category,
    is_asset_capex: line.is_asset_capex || line.line_category === "ASSET_CAPEX",
    capex_asset_coa_code:
      line.is_asset_capex || line.line_category === "ASSET_CAPEX"
        ? line.capex_asset_coa_code.trim() || "1501"
        : undefined,
    description: line.description.trim(),
    qty: Math.max(0.01, Number(line.qty) || 1),
    unit_price: clampNonNegative(line.unit_price),
    tax_rate: clampTaxRate(line.tax_rate),
  }));
}

export function areDraftBillLinesEqual(
  currentLines: DraftBillLineState[],
  originalLines: SupplierBillLineDto[],
): boolean {
  if (currentLines.length !== originalLines.length) return false;

  return currentLines.every((line, index) => {
    const orig = originalLines[index];
    if (!orig) return false;

    return (
      (line.purchase_order_line_id ?? "") === (orig.purchase_order_line_id ?? "") &&
      (line.product_id ?? "") === (orig.product_id ?? "") &&
      line.description.trim() === orig.description.trim() &&
      clampNonNegative(line.qty) === orig.qty &&
      clampNonNegative(line.unit_price) === orig.unit_price &&
      Math.abs(clampTaxRate(line.tax_rate) - orig.tax_rate) < 1e-6
    );
  });
}

export function formatBillDraftItemsSummary(
  lines: ReadonlyArray<DraftBillLineState>,
  totalQty: number,
): string {
  const validCount = lines.filter(
    (l) => Boolean(l.description.trim()) && (Number(l.qty) || 0) > 0,
  ).length;
  return `${validCount} ${validCount === 1 ? "line" : "lines"} · ${totalQty} ${totalQty === 1 ? "unit" : "units"}`;
}
