import type {
  CreditNoteLineDto,
  CreditNoteStatus,
  ReturnCondition,
} from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

const CREDIT_NOTE_TONE_OVERRIDES = {
  APPROVED: "sky",
  DRAFT: "neutral",
} as const;

/**
 * Semantic status badge tone shared across Credit Notes list and detail workspaces.
 */
export function resolveCreditNoteBadgeTone(
  status: CreditNoteStatus,
): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, CREDIT_NOTE_TONE_OVERRIDES);
}

/**
 * Semantic badge tone for Credit Note line return conditions.
 */
export function resolveReturnConditionBadgeTone(
  condition: ReturnCondition,
): ErpStatusBadgeTone {
  switch (condition) {
    case "AVAILABLE":
      return "mint";
    case "DAMAGED_QUARANTINE":
      return "warning";
    case "PRICE_ADJUSTMENT":
    default:
      return "neutral";
  }
}

export function resolveCreditNotePrintLabel(status: CreditNoteStatus): string {
  return status === "DRAFT" ? "Preview Draft" : "Print / PDF";
}

export interface CreditNoteQuantitySummary {
  total: number;
  restock: number;
  damaged: number;
  adjustment: number;
}

export function summarizeCreditNoteQuantities(
  lines: ReadonlyArray<Pick<CreditNoteLineDto, "qty" | "return_condition">>,
): CreditNoteQuantitySummary {
  return lines.reduce<CreditNoteQuantitySummary>(
    (acc, line) => {
      const qty = Number(line.qty) || 0;
      acc.total += qty;
      if (line.return_condition === "AVAILABLE") {
        acc.restock += qty;
      } else if (line.return_condition === "DAMAGED_QUARANTINE") {
        acc.damaged += qty;
      } else {
        acc.adjustment += qty;
      }
      return acc;
    },
    { total: 0, restock: 0, damaged: 0, adjustment: 0 },
  );
}
