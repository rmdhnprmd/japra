import type { DeliveryOrderDto, SalesInvoiceMode, SalesOrderDto } from "@japra/api-contract";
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
  "INVOICED",
  "PARTIALLY_PAID",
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
  invoiceMode: SalesInvoiceMode = "FULL",
  progressPercent = 0,
  selectedDeliveryOrders: DeliveryOrderDto[] = [],
): DraftSalesTotals {
  if (invoiceMode === "PROGRESS_TERMIN" && progressPercent > 0) {
    const ratio = Math.min(1, progressPercent / 100);
    const full = salesOrder.lines.reduce<DraftSalesTotals>(
      (acc, line) => {
        const qty = Math.max(0, Number(line.ordered_qty) || 0);
        const unitPrice = Math.max(0, Number(line.unit_price) || 0);
        const discount = Math.max(0, Number(line.discount_amount) || 0);
        const taxRate = Math.max(0, Number(line.tax_rate) || 0);
        const netSubtotal = Math.max(0, qty * unitPrice - discount);
        const taxAmount = netSubtotal * taxRate;
        return {
          subtotal: acc.subtotal + netSubtotal * ratio,
          discount: 0,
          tax: acc.tax + taxAmount * ratio,
          total: acc.total + (netSubtotal + taxAmount) * ratio,
          totalQty: acc.totalQty + 1,
        };
      },
      { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
    );
    return full;
  }

  if (invoiceMode === "DO_BASED" && selectedDeliveryOrders.length > 0) {
    const soLineMap = new Map(salesOrder.lines.map((l) => [l.id, l]));
    return selectedDeliveryOrders.reduce<DraftSalesTotals>(
      (acc, doItem) => {
        for (const doLine of doItem.lines) {
          const billQty = Math.max(
            0,
            doLine.remaining_to_invoice_qty ??
              Math.max(0, (doLine.dispatched_qty ?? 0) - (doLine.invoiced_qty ?? 0)),
          );
          if (billQty <= 0.0001) continue;
          const soLine = doLine.sales_order_line_id
            ? soLineMap.get(doLine.sales_order_line_id)
            : salesOrder.lines.find((l) => l.product_id === doLine.product_id);
          if (!soLine) continue;
          const orderedQty = Math.max(0.0001, Number(soLine.ordered_qty) || 1);
          const unitPrice = Math.max(0, Number(soLine.unit_price) || 0);
          const proRatedDiscount =
            (Math.max(0, Number(soLine.discount_amount) || 0) * billQty) / orderedQty;
          const netSub = Math.max(0, billQty * unitPrice - proRatedDiscount);
          const taxAmt = netSub * Math.max(0, Number(soLine.tax_rate) || 0);
          acc.subtotal += billQty * unitPrice;
          acc.discount += proRatedDiscount;
          acc.tax += taxAmt;
          acc.total += netSub + taxAmt;
          acc.totalQty += billQty;
        }
        return acc;
      },
      { subtotal: 0, discount: 0, tax: 0, total: 0, totalQty: 0 },
    );
  }

  return salesOrder.lines.reduce<DraftSalesTotals>(
    (acc, line) => {
      const qty = Math.max(
        0,
        line.remaining_to_invoice_qty ??
          Math.max(0, (Number(line.ordered_qty) || 0) - (Number(line.invoiced_qty) || 0)),
      );
      const orderedQty = Math.max(0.0001, Number(line.ordered_qty) || 1);
      const unitPrice = Math.max(0, Number(line.unit_price) || 0);
      const discount =
        (Math.max(0, Number(line.discount_amount) || 0) * qty) / orderedQty;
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
