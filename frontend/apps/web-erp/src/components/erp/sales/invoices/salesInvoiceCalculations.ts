import type { SalesOrderDto } from "@japra/api-contract";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import {
  clampNonNegative,
  clampTaxRate,
} from "@/components/erp/shared/line-items/lineItemUtils";
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";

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

export function getDefaultDueDate(daysAhead = 30, timezone?: string | null): string {
  const safeDays = Number.isFinite(daysAhead) && daysAhead >= 0 ? daysAhead : 30;
  return formatIsoDateInTimezone(new Date(Date.now() + safeDays * 86_400_000), timezone);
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
