import type { ReturnCondition } from "@japra/api-contract";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { computeSimpleLineAmounts } from "@/components/erp/shared/line-items/lineItemUtils";

export const RETURN_CONDITION_OPTIONS: ReadonlyArray<{
  value: ReturnCondition;
  label: string;
}> = [
  {
    value: "AVAILABLE",
    label: "AVAILABLE (Restock to Good Inventory)",
  },
  {
    value: "DAMAGED_QUARANTINE",
    label: "DAMAGED_QUARANTINE (Damaged / Quarantine)",
  },
  {
    value: "PRICE_ADJUSTMENT",
    label: "PRICE_ADJUSTMENT (Adjustment Only)",
  },
];

export interface DraftCreditNoteLineState {
  key: string;
  product_id: string;
  return_condition: ReturnCondition;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export function createEmptyDraftCreditNoteLine(
  key: string,
  overrides: Partial<DraftCreditNoteLineState> = {},
): DraftCreditNoteLineState {
  return {
    key,
    product_id: "",
    return_condition: "AVAILABLE",
    qty: "1",
    unit_price: "0",
    tax_rate: "0.11",
    ...overrides,
  };
}

export function computeDraftCreditNoteLineAmounts(
  line: DraftCreditNoteLineState,
) {
  return computeSimpleLineAmounts(line.qty, line.unit_price, line.tax_rate);
}

export function calculateDraftCreditNoteTotals(
  lines: DraftCreditNoteLineState[],
): DraftSalesTotals {
  return lines.reduce<DraftSalesTotals>(
    (acc, line) => {
      const amounts = computeDraftCreditNoteLineAmounts(line);
      if (amounts.qty <= 0) return acc;
      return {
        subtotal: acc.subtotal + amounts.subtotal,
        discount: 0,
        tax: acc.tax + amounts.taxAmount,
        total: acc.total + amounts.lineTotal,
        totalQty: acc.totalQty + amounts.qty,
      };
    },
    { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

export function serializeDraftCreditNoteLines(lines: DraftCreditNoteLineState[]) {
  return lines.map((line) => {
    const amounts = computeDraftCreditNoteLineAmounts(line);
    return {
      product_id: line.product_id || undefined,
      return_condition: line.return_condition,
      qty: Number(line.qty) || 1,
      unit_price: amounts.unitPrice,
      tax_rate: amounts.taxRate,
    };
  });
}
