import type {
  CreditNoteDto,
  DeliveryOrderDto,
  DeliveryOrderLineDto,
} from "@japra/api-contract";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import type { DeliveryOrderSortKey } from "@/lib/workspace/client/inventoryOperationsClient";

export type { DeliveryOrderSortKey };

export const DELIVERY_ORDER_TONE_OVERRIDES = {
  DISPATCHED: "mint",
  PARTIAL: "sky",
  PARTIAL_ON_HOLD: "sky",
  HOLD_OOS_CONFLICT: "danger",
} as const;

export const DELIVERY_ORDER_SORT_DEFAULT_DIRS: Partial<Record<DeliveryOrderSortKey, ErpSortDir>> = {
  do_number: "desc",
  customer: "asc",
  fulfillment: "desc",
  dispatched_at: "desc",
  dispatched_by: "asc",
  status: "asc",
};

export interface DeliveryOrderFulfillmentSummary {
  requestedTotal: number;
  dispatchedTotal: number;
  backorderTotal: number;
  lineCount: number;
  primaryLine: DeliveryOrderLineDto | null;
  extraLineCount: number;
  completionRatio: number;
  uomLabel: string;
}

export interface DeliveryOrdersCollectionSummary {
  orderCount: number;
  dispatchedUnits: number;
  requestedUnits: number;
  backorderUnits: number;
}

export interface CreditNoteReturnSummary {
  itemCount: number;
  totalQty: number;
  primarySku: string | null;
}

/** Summarizes requested, dispatched, and backorder quantities for a single Delivery Order. */
export function summarizeDeliveryOrderFulfillment(
  order: DeliveryOrderDto,
): DeliveryOrderFulfillmentSummary {
  let requestedTotal = 0;
  let dispatchedTotal = 0;
  let backorderTotal = 0;

  for (const line of order.lines) {
    requestedTotal += Number(line.requested_qty) || 0;
    dispatchedTotal += Number(line.dispatched_qty) || 0;
    backorderTotal += Number(line.backorder_qty) || 0;
  }

  const uomSet = new Set(
    order.lines.map((line) => line.uom_name.trim()).filter((uom) => uom.length > 0),
  );
  const uomLabel = uomSet.size === 1 ? (Array.from(uomSet)[0] ?? "units") : "units";

  return {
    requestedTotal,
    dispatchedTotal,
    backorderTotal,
    lineCount: order.lines.length,
    primaryLine: order.lines[0] ?? null,
    extraLineCount: Math.max(0, order.lines.length - 1),
    completionRatio: requestedTotal > 0 ? dispatchedTotal / requestedTotal : 0,
    uomLabel,
  };
}

/** Aggregates order and unit totals across the currently visible Delivery Orders. */
export function summarizeDeliveryOrdersCollection(
  orders: DeliveryOrderDto[],
): DeliveryOrdersCollectionSummary {
  let dispatchedUnits = 0;
  let requestedUnits = 0;
  let backorderUnits = 0;

  for (const order of orders) {
    const summary = summarizeDeliveryOrderFulfillment(order);
    dispatchedUnits += summary.dispatchedTotal;
    requestedUnits += summary.requestedTotal;
    backorderUnits += summary.backorderTotal;
  }

  return {
    orderCount: orders.length,
    dispatchedUnits,
    requestedUnits,
    backorderUnits,
  };
}

/** Summarizes line counts and quantities for an approved Credit Note awaiting receipt. */
export function summarizeCreditNoteReturn(note: CreditNoteDto): CreditNoteReturnSummary {
  const lines = note.lines ?? [];
  let totalQty = 0;

  for (const line of lines) {
    totalQty += Number(line.qty) || 0;
  }

  return {
    itemCount: lines.length,
    totalQty,
    primarySku: lines[0]?.sku ?? null,
  };
}

export function formatDeliveryOrderCourierSummary(
  order: Pick<DeliveryOrderDto, "courier_name" | "tracking_number">,
): string | null {
  const courier = order.courier_name?.trim();
  const tracking = order.tracking_number?.trim();
  if (courier) {
    return tracking ? `${courier} (${tracking})` : courier;
  }
  return tracking || null;
}

/**
 * Returns true when an active outbound Delivery Order has been dispatched/created
 * without a carrier tracking/waybill number yet.
 */
export function isDeliveryOrderMissingTracking(
  order: Pick<DeliveryOrderDto, "status" | "tracking_number">,
): boolean {
  return (
    order.status !== "CANCELLED" &&
    order.status !== "HOLD_OOS_CONFLICT" &&
    !order.tracking_number?.trim()
  );
}

/**
 * Builds a concise dispatcher subtitle combining courier, waybill, or a clear
 * "Pending waybill" prompt when tracking has not been added yet.
 */
export function formatDeliveryOrderLogisticsSubtitle(
  order: Pick<DeliveryOrderDto, "status" | "courier_name" | "tracking_number">,
): string | null {
  const summary = formatDeliveryOrderCourierSummary(order);
  if (!isDeliveryOrderMissingTracking(order)) {
    return summary;
  }
  return summary ? `${summary} · Pending waybill` : "Pending waybill";
}

/** Returns true when a Delivery Order can still accept logistics metadata updates. */
export function canUpdateDeliveryOrderLogistics(
  order: Pick<DeliveryOrderDto, "status">,
): boolean {
  return order.status !== "CANCELLED";
}
