import type { ProductDto, PurchaseOrderDto, PurchaseOrderLineDto } from "@japra/api-contract";
import {
  clampNonNegative,
  clampTaxRate,
  computeSimpleLineAmounts,
  resolveBranchStock,
} from "@/components/erp/shared/line-items/lineItemUtils";

export interface DraftPoLineState {
  key: string;
  product_id: string;
  uom_name: string;
  ordered_qty: string;
  unit_price: string;
  tax_rate: string;
  notes: string;
}

export interface DraftPoTotals {
  subtotal: number;
  tax: number;
  total: number;
  totalQty: number;
}

export function createEmptyDraftPoLine(
  key: string,
  products: ProductDto[] = [],
  prefillFirstProduct = false,
  branchId?: string | null,
): DraftPoLineState {
  const firstProduct = prefillFirstProduct ? products[0] : undefined;
  const branchStock = resolveBranchStock(firstProduct, branchId);
  const suggestedCost =
    branchStock && branchStock.avg_unit_cost > 0
      ? String(Math.round(branchStock.avg_unit_cost))
      : "0";

  return {
    key,
    product_id: firstProduct?.id ?? "",
    uom_name: firstProduct?.base_uom ?? "",
    ordered_qty: "1",
    unit_price: suggestedCost,
    tax_rate: String(firstProduct?.tax_rate ?? 0.11),
    notes: "",
  };
}

export function buildDraftPoLinesFromOrder(
  order: PurchaseOrderDto,
  products: ProductDto[],
): DraftPoLineState[] {
  if (order.lines.length > 0) {
    return order.lines.map((line, index) => ({
      key: line.id || `line-${index}`,
      product_id: line.product_id,
      uom_name: line.uom_name,
      ordered_qty: String(line.ordered_qty),
      unit_price: String(line.unit_price),
      tax_rate: String(line.tax_rate),
      notes: "",
    }));
  }

  return [createEmptyDraftPoLine("line-0", products, true, order.branch_id)];
}

export function calculateDraftPoTotals(lines: DraftPoLineState[]): DraftPoTotals {
  return lines.reduce<DraftPoTotals>(
    (acc, line) => {
      if (!line.product_id) return acc;
      const amounts = computeSimpleLineAmounts(
        line.ordered_qty,
        line.unit_price,
        line.tax_rate,
      );
      return {
        subtotal: acc.subtotal + amounts.subtotal,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
        totalQty: acc.totalQty + amounts.qty,
      };
    },
    { subtotal: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function serializeDraftPoLines(lines: DraftPoLineState[]) {
  return lines.map((line) => ({
    product_id: line.product_id,
    uom_name: line.uom_name.trim() || undefined,
    ordered_qty: Number(line.ordered_qty) || 1,
    unit_price: clampNonNegative(line.unit_price),
    tax_rate: clampTaxRate(line.tax_rate),
    notes: line.notes.trim() || undefined,
  }));
}

/**
 * Compares edited draft line items against the original hydrated PO lines
 * using normalized values so the edit modal can accurately track dirty state.
 */
export function areDraftPoLinesEqual(
  currentLines: DraftPoLineState[],
  originalLines: PurchaseOrderLineDto[],
): boolean {
  if (currentLines.length !== originalLines.length) return false;

  return currentLines.every((line, index) => {
    const orig = originalLines[index];
    if (!orig) return false;

    return (
      line.product_id === orig.product_id &&
      line.uom_name.trim() === (orig.uom_name ?? "").trim() &&
      clampNonNegative(line.ordered_qty) === orig.ordered_qty &&
      clampNonNegative(line.unit_price) === orig.unit_price &&
      Math.abs(clampTaxRate(line.tax_rate) - orig.tax_rate) < 1e-6
    );
  });
}

export function formatPoDraftItemsSummary(
  lines: ReadonlyArray<DraftPoLineState>,
  totalQty: number,
): string {
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;
  return `${selectedItemCount} SKU${selectedItemCount === 1 ? "" : "s"} · ${totalQty} unit${totalQty === 1 ? "" : "s"}`;
}
