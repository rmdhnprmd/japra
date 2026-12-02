import type { SalesOrderDto } from "@japra/api-contract";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import {
  clampNonNegative,
  clampTaxRate,
} from "@/components/erp/shared/line-items/lineItemUtils";
import type { createSalesInvoice } from "@/lib/workspace/workspaceClient";

export type CreateSalesInvoicePayload = Parameters<typeof createSalesInvoice>[0];

export interface DraftSalesInvoiceLineState {
  key: string;
  product_id: string;
  description: string;
  qty: string;
  unit_price: string;
  tax_rate: string;
}

export interface DraftSalesInvoiceLineAmounts {
  qty: number;
  unitPrice: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  lineTotal: number;
}

export const INVOICABLE_SALES_ORDER_STATUSES = [
  "CONFIRMED",
  "PARTIALLY_DELIVERED",
  "DELIVERED",
] as const;

export function getDefaultDueDate(daysAhead = 30): string {
  const safeDays = Number.isFinite(daysAhead) && daysAhead >= 0 ? daysAhead : 30;
  return new Date(Date.now() + safeDays * 86_400_000).toISOString().slice(0, 10);
}

export function createEmptyDraftSalesInvoiceLine(
  key: string,
): DraftSalesInvoiceLineState {
  return {
    key,
    product_id: "",
    description: "",
    qty: "1",
    unit_price: "0",
    tax_rate: "0.11",
  };
}

export function computeDraftSalesInvoiceLineAmounts(
  line: DraftSalesInvoiceLineState,
): DraftSalesInvoiceLineAmounts {
  const qty = clampNonNegative(line.qty);
  const unitPrice = clampNonNegative(line.unit_price);
  const taxRate = clampTaxRate(line.tax_rate);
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

export function calculateDraftSalesInvoiceTotals(
  lines: DraftSalesInvoiceLineState[],
): DraftSalesTotals {
  return lines.reduce<DraftSalesTotals>(
    (acc, line) => {
      const amounts = computeDraftSalesInvoiceLineAmounts(line);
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

export function calculateSalesOrderPreviewTotals(
  salesOrder: SalesOrderDto,
): DraftSalesTotals {
  return salesOrder.lines.reduce<DraftSalesTotals>(
    (acc, line) => {
      const qty = Math.max(0, Number(line.ordered_qty) || 0);
      const unitPrice = Math.max(0, Number(line.unit_price) || 0);
      const discount = Math.max(0, Number(line.discount_amount) || 0);
      const taxRate = Math.max(0, Number(line.tax_rate) || 0);
      const grossSubtotal = qty * unitPrice;
      const clampedDiscount = Math.min(grossSubtotal, discount);
      const netSubtotal = Math.max(0, grossSubtotal - clampedDiscount);
      const taxAmount = netSubtotal * taxRate;

      return {
        subtotal: acc.subtotal + grossSubtotal,
        discount: acc.discount + clampedDiscount,
        tax: acc.tax + taxAmount,
        total: acc.total + netSubtotal + taxAmount,
        totalQty: acc.totalQty + qty,
      };
    },
    { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
  );
}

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
