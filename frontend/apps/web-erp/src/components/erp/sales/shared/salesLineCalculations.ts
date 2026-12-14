import type { ProductDto } from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
} from "@/components/erp/shared/line-items/lineItemUtils";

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

/**
 * Creates a blank draft sales line state, optionally prefilling defaults from the first product.
 */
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

/**
 * Computes clamped numeric quantities, discounts, taxes, and line totals from raw draft inputs.
 */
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

/**
 * Checks whether a single draft line's discount exceeds its rounded gross subtotal.
 */
export function isLineDiscountExceedingSubtotal(line: DraftSalesLineState): boolean {
  const { discount, grossSubtotal } = computeDraftSalesLineAmounts(line);
  const roundedSubtotal = Math.round(grossSubtotal * 100) / 100;
  return discount > roundedSubtotal + 1e-6;
}

/**
 * Returns the first line whose discount exceeds its gross subtotal, or null when valid.
 */
export function findLineDiscountExceedingSubtotal(
  lines: DraftSalesLineState[],
): { index: number; discount: number; grossSubtotal: number } | null {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) continue;
    const { discount, grossSubtotal } = computeDraftSalesLineAmounts(line);
    const roundedSubtotal = Math.round(grossSubtotal * 100) / 100;
    if (discount > roundedSubtotal + 1e-6) {
      return { index, discount, grossSubtotal: roundedSubtotal };
    }
  }
  return null;
}

/**
 * Aggregates subtotal, discount, tax, grand total, and quantity across active product lines.
 */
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
