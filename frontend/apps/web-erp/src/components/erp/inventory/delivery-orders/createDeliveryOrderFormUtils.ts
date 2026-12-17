import type { SalesOrderDto, SalesOrderLineDto } from "@japra/api-contract";
import { clampNonNegative } from "@/components/erp/shared/line-items/lineItemUtils";

export type DeliveryResolutionMode = "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";

export const DELIVERY_RESOLUTION_LABELS: Record<DeliveryResolutionMode, string> = {
  NORMAL: "Normal Full Dispatch",
  PARTIAL_DELIVERY: "Partial Delivery (OOS Split)",
  HOLD_ORDER: "Hold Order (On Backorder)",
};

export const DELIVERY_RESOLUTION_OPTIONS: ReadonlyArray<{
  value: DeliveryResolutionMode;
  label: string;
}> = [
  { value: "NORMAL", label: "Normal Full" },
  { value: "PARTIAL_DELIVERY", label: "Partial (OOS Split)" },
  { value: "HOLD_ORDER", label: "Hold (Backorder)" },
];

export interface DeliveryOrderSummary {
  selectedLineCount: number;
  totalDispatchQty: number;
  totalRemainingAfter: number;
  estimatedValue: number;
  hasOverDispatch: boolean;
}

export function buildDeliveryLineDefaults(
  so: SalesOrderDto | undefined,
): Record<string, string> {
  if (!so) return {};
  const defaults: Record<string, string> = {};
  for (const line of so.lines) {
    if (line.remaining_qty > 0) {
      defaults[line.id] = String(line.remaining_qty);
    }
  }
  return defaults;
}

export function buildZeroDeliveryLineQtys(
  lines: readonly SalesOrderLineDto[],
): Record<string, string> {
  const zeroed: Record<string, string> = {};
  for (const line of lines) {
    zeroed[line.id] = "0";
  }
  return zeroed;
}

export function computeDeliveryOrderSummary(
  selectedSo: SalesOrderDto | null,
  deliverableLines: readonly SalesOrderLineDto[],
  lineQtys: Readonly<Record<string, string>>,
): DeliveryOrderSummary {
  if (!selectedSo) {
    return {
      selectedLineCount: 0,
      totalDispatchQty: 0,
      totalRemainingAfter: 0,
      estimatedValue: 0,
      hasOverDispatch: false,
    };
  }

  return deliverableLines.reduce<DeliveryOrderSummary>(
    (acc, line) => {
      const qty = clampNonNegative(lineQtys[line.id] ?? 0);
      const over = qty > line.remaining_qty + 1e-6;
      return {
        selectedLineCount: acc.selectedLineCount + (qty > 0 ? 1 : 0),
        totalDispatchQty: acc.totalDispatchQty + qty,
        totalRemainingAfter: acc.totalRemainingAfter + Math.max(0, line.remaining_qty - qty),
        estimatedValue: acc.estimatedValue + qty * line.unit_price,
        hasOverDispatch: acc.hasOverDispatch || over,
      };
    },
    {
      selectedLineCount: 0,
      totalDispatchQty: 0,
      totalRemainingAfter: 0,
      estimatedValue: 0,
      hasOverDispatch: false,
    },
  );
}

export function validateAndBuildDeliveryOrderPayload(input: {
  selectedSo: SalesOrderDto | null;
  deliverableLines: readonly SalesOrderLineDto[];
  lineQtys: Readonly<Record<string, string>>;
  strategyMap?: Readonly<Record<string, "FEFO" | "FIFO">>;
  batchIdMap?: Readonly<Record<string, string>>;
  summary: DeliveryOrderSummary;
  branchParam?: string;
  courier: string;
  trackingNo: string;
  notes: string;
  resolutionMode: DeliveryResolutionMode;
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        branch_id?: string;
        sales_order_id: string;
        courier_name?: string;
        tracking_number?: string;
        notes?: string;
        resolution_mode: DeliveryResolutionMode;
        lines: Array<{
          sales_order_line_id: string;
          qty: number;
          batch_id?: string | null;
          allocation_strategy?: "FEFO" | "FIFO" | null;
        }>;
      };
    } {
  if (!input.selectedSo) {
    return {
      ok: false,
      error: "Select a confirmed or partially delivered sales order first.",
    };
  }
  if (input.summary.hasOverDispatch) {
    return {
      ok: false,
      error:
        "Dispatch quantity must stay within the remaining open quantity on the sales order.",
    };
  }

  const payloadLines = input.deliverableLines
    .map((line) => ({
      sales_order_line_id: line.id,
      qty: clampNonNegative(input.lineQtys[line.id] ?? 0),
      allocation_strategy: input.strategyMap?.[line.id] ?? "FEFO",
      batch_id: input.batchIdMap?.[line.id]?.trim() || undefined,
    }))
    .filter((row) => row.qty > 0);

  if (payloadLines.length === 0) {
    return {
      ok: false,
      error: "Enter a dispatch quantity greater than 0 for at least one line.",
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: input.selectedSo.branch_id || input.branchParam,
      sales_order_id: input.selectedSo.id,
      courier_name: input.courier.trim() || undefined,
      tracking_number: input.trackingNo.trim() || undefined,
      notes: input.notes.trim() || undefined,
      resolution_mode: input.resolutionMode,
      lines: payloadLines,
    },
  };
}
