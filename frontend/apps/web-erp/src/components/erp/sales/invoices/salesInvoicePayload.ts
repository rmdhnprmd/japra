import type { SalesInvoiceMode } from "@japra/api-contract";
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
  invoiceMode?: SalesInvoiceMode;
  deliveryOrderIds?: string[];
  progressPercent?: string;
  progressLabel?: string;
  autoAllocateNsfp?: boolean;
  customerId: string;
  dueDate: string;
  taxInvoiceNo: string;
  currencyCode?: string;
  exchangeRate?: string;
  costCenterId?: string;
  departmentId?: string;
  projectId?: string;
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
  const currencyCode = (input.currencyCode || "IDR").toUpperCase();
  const parsedRate = Number(input.exchangeRate);
  const exchangeRate =
    currencyCode === "IDR"
      ? 1
      : Number.isFinite(parsedRate) && parsedRate > 0
        ? parsedRate
        : undefined;
  if (currencyCode !== "IDR" && exchangeRate === undefined) {
    return {
      ok: false,
      error: "Enter a positive exchange rate for non-IDR currency.",
    };
  }
  const dimensionFields = {
    cost_center_id: input.costCenterId || undefined,
    department_id: input.departmentId || undefined,
    project_id: input.projectId || undefined,
  };

  if (input.salesOrderId) {
    const mode = input.invoiceMode ?? "FULL";
    const parsedPct = Number(input.progressPercent);
    if (mode === "PROGRESS_TERMIN" && (!Number.isFinite(parsedPct) || parsedPct <= 0 || parsedPct > 100)) {
      return {
        ok: false,
        error: "Enter a progress billing percentage between 0.01% and 100%.",
      };
    }
    if (mode === "DO_BASED" && (!input.deliveryOrderIds || input.deliveryOrderIds.length === 0)) {
      return {
        ok: false,
        error: "Select at least one dispatched Delivery Order for DO-based invoicing.",
      };
    }

    return {
      ok: true,
      payload: {
        branch_id: input.effectiveBranchId,
        sales_order_id: input.salesOrderId,
        invoice_mode: mode,
        delivery_order_ids: mode === "DO_BASED" ? input.deliveryOrderIds : undefined,
        progress_percent: mode === "PROGRESS_TERMIN" ? parsedPct : undefined,
        progress_label:
          mode === "PROGRESS_TERMIN" ? input.progressLabel?.trim() || undefined : undefined,
        due_date: input.dueDate,
        tax_invoice_no: trimmedTaxInvoiceNo,
        auto_allocate_nsfp: input.autoAllocateNsfp,
        currency_code: currencyCode,
        exchange_rate: exchangeRate,
        ...dimensionFields,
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
      auto_allocate_nsfp: input.autoAllocateNsfp,
      currency_code: currencyCode,
      exchange_rate: exchangeRate,
      ...dimensionFields,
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
