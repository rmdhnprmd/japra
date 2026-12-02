import {
  serializeDraftCreditNoteLines,
  type DraftCreditNoteLineState,
} from "@/components/erp/sales/credit-notes/creditNoteLineUtils";
import type { createCreditNote } from "@/lib/workspace/workspaceClient";

export type CreateCreditNotePayload = Parameters<typeof createCreditNote>[0];

export type CreditNoteValidationResult =
  | { ok: true; payload: CreateCreditNotePayload }
  | { ok: false; error: string };

/**
 * Validates draft Credit Note inputs and serializes the API creation payload.
 */
export function validateAndBuildCreditNotePayload({
  effectiveBranchId,
  salesInvoiceId,
  reason,
  notes,
  lines,
}: {
  effectiveBranchId: string;
  salesInvoiceId: string;
  reason: string;
  notes: string;
  lines: DraftCreditNoteLineState[];
}): CreditNoteValidationResult {
  if (!effectiveBranchId) {
    return { ok: false, error: "Select a target branch before creating a Credit Note." };
  }
  if (!salesInvoiceId) {
    return { ok: false, error: "Select a Sales Invoice first." };
  }
  if (!reason.trim()) {
    return { ok: false, error: "Enter a return or adjustment reason." };
  }
  if (
    lines.length === 0 ||
    lines.some((line) => {
      const qty = Number(line.qty);
      const unitPrice = Number(line.unit_price);
      return Number.isNaN(qty) || qty <= 0 || Number.isNaN(unitPrice) || unitPrice < 0;
    })
  ) {
    return {
      ok: false,
      error: "Enter a quantity greater than 0 and valid unit credit amount on every line.",
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: effectiveBranchId,
      sales_invoice_id: salesInvoiceId,
      reason: reason.trim(),
      notes: notes.trim() || undefined,
      lines: serializeDraftCreditNoteLines(lines),
    },
  };
}
