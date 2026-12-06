import type { CreditNoteLineDto, ReturnCondition } from "@japra/api-contract";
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

export type HydratableCreditNoteLine = Pick<
  CreditNoteLineDto,
  "product_id" | "return_condition" | "qty" | "unit_price" | "tax_rate"
>;

export function hydrateDraftCreditNoteLines(
  lines: ReadonlyArray<HydratableCreditNoteLine>,
): DraftCreditNoteLineState[] {
  if (lines.length === 0) {
    return [createEmptyDraftCreditNoteLine("line-1")];
  }
  return lines.map((line, index) => ({
    key: `line-${index + 1}`,
    product_id: line.product_id ?? "",
    return_condition: line.return_condition,
    qty: String(line.qty),
    unit_price: String(line.unit_price),
    tax_rate: String(line.tax_rate ?? 0.11),
  }));
}

export function areDraftCreditNoteLinesEqual(
  draftLines: ReadonlyArray<DraftCreditNoteLineState>,
  originalLines: ReadonlyArray<HydratableCreditNoteLine>,
): boolean {
  if (draftLines.length !== originalLines.length) return false;
  return draftLines.every((draft, idx) => {
    const orig = originalLines[idx];
    if (!orig) return false;
    return (
      (draft.product_id || null) === (orig.product_id ?? null) &&
      draft.return_condition === orig.return_condition &&
      Math.abs((Number(draft.qty) || 0) - Number(orig.qty)) < 0.0001 &&
      Math.abs((Number(draft.unit_price) || 0) - Number(orig.unit_price)) < 0.0001 &&
      Math.abs((Number(draft.tax_rate) || 0) - Number(orig.tax_rate ?? 0.11)) < 0.0001
    );
  });
}

export function formatCreditNoteItemsSummary(
  lines: ReadonlyArray<DraftCreditNoteLineState>,
  totalQty: number,
): string {
  const count = lines.length;
  return `${count} line${count === 1 ? "" : "s"} · ${totalQty} unit${totalQty === 1 ? "" : "s"}`;
}
