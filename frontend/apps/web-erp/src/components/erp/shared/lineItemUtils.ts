import type { ProductDto } from "@japra/api-contract";

export const STANDARD_TAX_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "0", label: "0% (Non-PPN)" },
  { value: "0.11", label: "11% (PPN)" },
  { value: "0.12", label: "12% (PPN)" },
];

export function clampNonNegative(value: string | number): number {
  return Math.max(0, Number(value) || 0);
}

export function clampTaxRate(value: string | number): number {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

export function computeSimpleLineAmounts(
  qtyInput: string | number,
  unitPriceInput: string | number,
  taxRateInput: string | number,
) {
  const qty = clampNonNegative(qtyInput);
  const unitPrice = clampNonNegative(unitPriceInput);
  const taxRate = clampTaxRate(taxRateInput);
  const subtotal = qty * unitPrice;
  const taxAmount = subtotal * taxRate;
  return {
    qty,
    unitPrice,
    taxRate,
    subtotal,
    taxAmount,
    lineTotal: subtotal + taxAmount,
  };
}

export function resolveProductUomOptions(
  product: ProductDto | undefined,
  fallbackUom: string,
): string[] {
  if (!product) {
    return fallbackUom ? [fallbackUom] : [];
  }
  return [product.base_uom, ...product.uoms.map((u) => u.uom_name)].filter(
    (value, idx, arr) => arr.indexOf(value) === idx,
  );
}

export function resolveBranchStock(
  product: ProductDto | undefined,
  branchId?: string | null,
) {
  if (!product) return undefined;
  return (
    product.stocks.find((s) => !branchId || s.branch_id === branchId) ??
    product.stocks[0]
  );
}
