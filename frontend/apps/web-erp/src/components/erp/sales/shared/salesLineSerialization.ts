import {
  computeDraftSalesLineAmounts,
  createEmptyDraftSalesLine,
  type DraftSalesLineState,
} from "./salesLineCalculations";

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

function serializeDraftLineBase(line: DraftSalesLineState) {
  const amounts = computeDraftSalesLineAmounts(line);
  return {
    product_id: line.product_id,
    uom_name: line.uom_name.trim() || undefined,
    unit_price: amounts.unitPrice,
    discount_amount: amounts.discount,
    tax_rate: amounts.taxRate,
  };
}

/**
 * Serializes draft sales lines into quotation API line payloads.
 */
export function serializeDraftQuotationLines(lines: DraftSalesLineState[]) {
  return lines.map((line) => ({
    ...serializeDraftLineBase(line),
    qty: Number(line.qty) || 1,
  }));
}

/**
 * Serializes draft sales lines into sales order API line payloads.
 */
export function serializeDraftSalesOrderLines(lines: DraftSalesLineState[]) {
  return lines.map((line) => ({
    ...serializeDraftLineBase(line),
    ordered_qty: Number(line.qty) || 1,
  }));
}

/**
 * Hydrates persisted sales document lines into editable draft line states.
 */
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
