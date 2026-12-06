import type { ProductDto } from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
  resolveBranchStock,
  resolveProductUomOptions,
  STANDARD_TAX_OPTIONS,
} from "@/components/erp/shared/line-items/lineItemUtils";

export { resolveBranchStock, resolveProductUomOptions, STANDARD_TAX_OPTIONS };

export interface DraftSalesLineState {
  key: string;
  product_id: string;
  uom_name: string;
  qty: string;
  unit_price: string;
  discount_amount: string;
  tax_rate: string;
}

export interface DraftSalesLineAmounts {
  qty: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  grossSubtotal: number;
  clampedDiscount: number;
  netSubtotal: number;
  taxAmount: number;
  lineTotal: number;
}

export interface DraftSalesTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  totalQty: number;
}

export function createEmptyDraftSalesLine(
  key: string,
  products: ProductDto[] = [],
  prefillFirstProduct = false,
): DraftSalesLineState {
  const firstProduct = prefillFirstProduct ? products[0] : undefined;
  const suggestedPrice =
    firstProduct && firstProduct.default_sell_price > 0
      ? String(Math.round(firstProduct.default_sell_price))
      : "0";

  return {
    key,
    product_id: firstProduct?.id ?? "",
    uom_name: firstProduct?.base_uom ?? "",
    qty: "1",
    unit_price: suggestedPrice,
    discount_amount: "0",
    tax_rate: String(firstProduct?.tax_rate ?? 0.11),
  };
}

export function computeDraftSalesLineAmounts(
  line: DraftSalesLineState,
): DraftSalesLineAmounts {
  const qty = clampNonNegative(line.qty);
  const unitPrice = clampNonNegative(line.unit_price);
  const discount = clampNonNegative(line.discount_amount);
  const taxRate = clampTaxRate(line.tax_rate);
  const grossSubtotal = qty * unitPrice;
  const clampedDiscount = Math.min(grossSubtotal, discount);
  const netSubtotal = Math.max(0, grossSubtotal - discount);
  const taxAmount = netSubtotal * taxRate;

  return {
    qty,
    unitPrice,
    discount,
    taxRate,
    grossSubtotal,
    clampedDiscount,
    netSubtotal,
    taxAmount,
    lineTotal: netSubtotal + taxAmount,
  };
}

export function calculateDraftSalesTotals(
  lines: DraftSalesLineState[],
): DraftSalesTotals {
  return lines.reduce<DraftSalesTotals>(
    (acc, line) => {
      if (!line.product_id) return acc;
      const amounts = computeDraftSalesLineAmounts(line);
      return {
        subtotal: acc.subtotal + amounts.grossSubtotal,
        discount: acc.discount + amounts.clampedDiscount,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
        totalQty: acc.totalQty + amounts.qty,
      };
    },
    { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function serializeDraftQuotationLines(lines: DraftSalesLineState[]) {
  return lines.map((line) => {
    const amounts = computeDraftSalesLineAmounts(line);
    return {
      product_id: line.product_id,
      uom_name: line.uom_name.trim() || undefined,
      qty: Number(line.qty) || 1,
      unit_price: amounts.unitPrice,
      discount_amount: amounts.discount,
      tax_rate: amounts.taxRate,
    };
  });
}

export function serializeDraftSalesOrderLines(lines: DraftSalesLineState[]) {
  return lines.map((line) => {
    const amounts = computeDraftSalesLineAmounts(line);
    return {
      product_id: line.product_id,
      uom_name: line.uom_name.trim() || undefined,
      ordered_qty: Number(line.qty) || 1,
      unit_price: amounts.unitPrice,
      discount_amount: amounts.discount,
      tax_rate: amounts.taxRate,
    };
  });
}

export interface HydratableSalesLine {
  id: string;
  product_id: string;
  uom_name: string;
  qty?: number;
  ordered_qty?: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
}

export function hydrateDraftSalesLines(
  lines: HydratableSalesLine[],
): DraftSalesLineState[] {
  if (lines.length === 0) {
    return [createEmptyDraftSalesLine("line-1")];
  }

  return lines.map((line, index) => ({
    key: line.id || `line-${index + 1}`,
    product_id: line.product_id,
    uom_name: line.uom_name ?? "",
    qty: String(line.qty ?? line.ordered_qty ?? 1),
    unit_price: String(line.unit_price ?? 0),
    discount_amount: String(line.discount_amount ?? 0),
    tax_rate: String(line.tax_rate ?? 0.11),
  }));
}

/**
 * Compares edited draft line items against the original hydrated sales lines
 * using normalized values so edit modals can accurately track dirty state.
 */
export function areDraftSalesLinesEqual(
  currentLines: DraftSalesLineState[],
  originalLines: HydratableSalesLine[],
): boolean {
  if (currentLines.length !== originalLines.length) return false;

  return currentLines.every((line, index) => {
    const orig = originalLines[index];
    if (!orig) return false;
    const amounts = computeDraftSalesLineAmounts(line);
    const origQty = orig.qty ?? orig.ordered_qty ?? 1;

    return (
      line.product_id === orig.product_id &&
      line.uom_name.trim() === (orig.uom_name ?? "").trim() &&
      amounts.qty === origQty &&
      amounts.unitPrice === (orig.unit_price ?? 0) &&
      amounts.discount === (orig.discount_amount ?? 0) &&
      Math.abs(amounts.taxRate - (orig.tax_rate ?? 0.11)) < 1e-6
    );
  });
}
