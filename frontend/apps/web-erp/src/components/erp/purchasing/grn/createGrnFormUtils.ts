import type { PurchaseOrderDto } from "@japra/api-contract";
import { clampNonNegative } from "@/components/erp/shared/line-items/lineItemUtils";

export interface GrnLineMaps {
  goodQtyMap: Record<string, string>;
  damagedQtyMap: Record<string, string>;
  lineNotesMap: Record<string, string>;
  batchNoMap: Record<string, string>;
  expiryDateMap: Record<string, string>;
  binIdMap: Record<string, string>;
}

export interface GrnSummary {
  totalGood: number;
  totalDamaged: number;
  estimatedValue: number;
  inspectedLines: number;
  hasOverReceive: boolean;
}

/**
 * Builds initial GRN line quantity and note maps from a receivable purchase order.
 */
export function buildGrnPoLineMaps(po: PurchaseOrderDto | undefined): GrnLineMaps {
  if (!po) {
    return {
      goodQtyMap: {},
      damagedQtyMap: {},
      lineNotesMap: {},
      batchNoMap: {},
      expiryDateMap: {},
      binIdMap: {},
    };
  }
  const goodQtyMap: Record<string, string> = {};
  const damagedQtyMap: Record<string, string> = {};
  const lineNotesMap: Record<string, string> = {};
  const batchNoMap: Record<string, string> = {};
  const expiryDateMap: Record<string, string> = {};
  const binIdMap: Record<string, string> = {};
  for (const line of po.lines) {
    goodQtyMap[line.id] = String(line.remaining_qty);
    damagedQtyMap[line.id] = "0";
    lineNotesMap[line.id] = "";
    batchNoMap[line.id] = "";
    expiryDateMap[line.id] = "";
    binIdMap[line.id] = "";
  }
  return { goodQtyMap, damagedQtyMap, lineNotesMap, batchNoMap, expiryDateMap, binIdMap };
}

/**
 * Builds a zeroed quantity map for every line on a purchase order.
 */
export function buildGrnZeroQtyMap(po: PurchaseOrderDto): Record<string, string> {
  const zeroMap: Record<string, string> = {};
  for (const line of po.lines) {
    zeroMap[line.id] = "0";
  }
  return zeroMap;
}

/**
 * Computes accepted/damaged totals, estimated value, and over-receive flag for GRN lines.
 */
export function computeGrnSummary(
  selectedPo: PurchaseOrderDto | null,
  goodQtyMap: Readonly<Record<string, string>>,
  damagedQtyMap: Readonly<Record<string, string>>,
): GrnSummary {
  if (!selectedPo) {
    return {
      totalGood: 0,
      totalDamaged: 0,
      estimatedValue: 0,
      inspectedLines: 0,
      hasOverReceive: false,
    };
  }

  return selectedPo.lines.reduce<GrnSummary>(
    (acc, line) => {
      const good = clampNonNegative(goodQtyMap[line.id] ?? 0);
      const damaged = clampNonNegative(damagedQtyMap[line.id] ?? 0);
      const over = good > line.remaining_qty + 1e-6;
      return {
        totalGood: acc.totalGood + good,
        totalDamaged: acc.totalDamaged + damaged,
        estimatedValue: acc.estimatedValue + good * line.unit_price,
        inspectedLines: acc.inspectedLines + (good + damaged > 0 ? 1 : 0),
        hasOverReceive: acc.hasOverReceive || over,
      };
    },
    {
      totalGood: 0,
      totalDamaged: 0,
      estimatedValue: 0,
      inspectedLines: 0,
      hasOverReceive: false,
    },
  );
}

/**
 * Validates GRN form inputs and constructs the submission payload for recordGrn.
 */
export function validateAndBuildGrnPayload(input: {
  selectedPo: PurchaseOrderDto | null;
  summary: GrnSummary;
  branchParam?: string;
  deliveryNo: string;
  notes: string;
  goodQtyMap: Readonly<Record<string, string>>;
  damagedQtyMap: Readonly<Record<string, string>>;
  lineNotesMap: Readonly<Record<string, string>>;
  batchNoMap?: Readonly<Record<string, string>>;
  expiryDateMap?: Readonly<Record<string, string>>;
  binIdMap?: Readonly<Record<string, string>>;
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        branch_id?: string;
        purchase_order_id: string;
        vendor_delivery_no?: string;
        notes?: string;
        lines: Array<{
          purchase_order_line_id: string;
          received_qty: number;
          damaged_qty?: number;
          batch_number?: string | null;
          expiry_date?: string | null;
          bin_id?: string | null;
          notes?: string;
        }>;
      };
    } {
  if (!input.selectedPo) {
    return {
      ok: false,
      error: "Select an approved or partially received purchase order first.",
    };
  }

  if (input.summary.totalGood + input.summary.totalDamaged <= 0) {
    return {
      ok: false,
      error: "Enter a received quantity (Good Qty or Damaged/RTV) for at least one line.",
    };
  }

  if (input.summary.hasOverReceive) {
    return {
      ok: false,
      error: "Accepted Good Qty must stay within the remaining open PO quantity.",
    };
  }

  return {
    ok: true,
    payload: {
      branch_id: input.selectedPo.branch_id || input.branchParam,
      purchase_order_id: input.selectedPo.id,
      vendor_delivery_no: input.deliveryNo.trim() || undefined,
      notes: input.notes.trim() || undefined,
      lines: input.selectedPo.lines.map((line) => ({
        purchase_order_line_id: line.id,
        received_qty: Number(input.goodQtyMap[line.id] ?? 0) || 0,
        damaged_qty: Number(input.damagedQtyMap[line.id] ?? 0) || 0,
        batch_number: input.batchNoMap?.[line.id]?.trim() || undefined,
        expiry_date: input.expiryDateMap?.[line.id]?.trim() || undefined,
        bin_id: input.binIdMap?.[line.id]?.trim() || undefined,
        notes: input.lineNotesMap[line.id]?.trim() || undefined,
      })),
    },
  };
}
