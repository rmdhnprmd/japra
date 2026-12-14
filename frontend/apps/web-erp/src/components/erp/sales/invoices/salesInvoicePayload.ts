import type { createSalesInvoice } from "@/lib/workspace/workspaceClient";
import {
  computeDraftSalesInvoiceLineAmounts,
  type DraftSalesInvoiceLineState,
} from "./salesInvoiceCalculations";

export type CreateSalesInvoicePayload = Parameters<typeof createSalesInvoice>[0];

type InvoicePayloadValidationResult =
  | { ok: true; payload: CreateSalesInvoicePayload }
  | { ok: false; error: string };

export function validateAndBuildSalesInvoicePayload(input: {
  effectiveBranchId: string;
  salesOrderId: string;
  customerId: string;
  dueDate: string;
  taxInvoiceNo: string;
  notes: string;
  lines: DraftSalesInvoiceLineState[];
}): InvoicePayloadValidationResult {
  if (!input.effectiveBranchId) {
    return {
      ok: false,
      error: "Select a target branch before issuing a Sales Invoice.",
    };
  }

  if (!input.dueDate.trim()) {
    return {
      ok: false,
      error: "Enter a due date for the Sales Invoice.",
    };
  }

  const trimmedTaxInvoiceNo = input.taxInvoiceNo.trim() || undefined;
  const trimmedNotes = input.notes.trim() || undefined;

  if (input.salesOrderId) {
    return {
      ok: true,
      payload: {
        branch_id: input.effectiveBranchId,
        sales_order_id: input.salesOrderId,
        due_date: input.dueDate,
        tax_invoice_no: trimmedTaxInvoiceNo,
        notes: trimmedNotes,
      },
    };
  }

  if (!input.customerId) {
    return {
      ok: false,
      error: "Select a Source Sales Order or choose a Customer for a manual invoice.",
    };
  }

  if (input.lines.length === 0) {
    return {
      ok: false,
      error: "Add at least one invoice line item.",
    };
  }

  const invalidLineIndex = input.lines.findIndex(
    (line) =>
      !line.description.trim() ||
      (Number(line.qty) || 0) <= 0 ||
      (Number(line.unit_price) || 0) < 0,
  );
  if (invalidLineIndex >= 0) {
    return {
      ok: false,
      error: `Line #${invalidLineIndex + 1} requires a description, quantity greater than 0, and a valid unit price.`,
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: input.effectiveBranchId,
      customer_id: input.customerId,
      due_date: input.dueDate,
      tax_invoice_no: trimmedTaxInvoiceNo,
      notes: trimmedNotes,
      lines: input.lines.map((line) => {
        const amounts = computeDraftSalesInvoiceLineAmounts(line);
        return {
          product_id: line.product_id || undefined,
          description: line.description.trim(),
          qty: amounts.qty,
          unit_price: amounts.unitPrice,
          tax_rate: amounts.taxRate,
        };
      }),
    },
  };
}
