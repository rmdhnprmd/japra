import type {
  StockAdjustmentDto,
  StockAdjustmentReasonCode,
} from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

export type AdjustmentStatusFilter =
  | "ALL"
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "CANCELLED";

export const ADJUSTMENT_STATUS_TABS: ReadonlyArray<
  StatusLabelOption<AdjustmentStatusFilter>
> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "CANCELLED", label: "Cancelled" },
];

export const ADJUSTMENT_REASON_OPTIONS: ReadonlyArray<{
  value: StockAdjustmentReasonCode;
  label: string;
  direction: "negative" | "positive";
  glHint: string;
}> = [
  {
    value: "DAMAGED",
    label: "Damaged / Broken",
    direction: "negative",
    glHint: "Dr 5103 Inventory Shrinkage / Cr 1130 Inventory",
  },
  {
    value: "EXPIRED",
    label: "Expired / Spoilage",
    direction: "negative",
    glHint: "Dr 5103 Inventory Shrinkage / Cr 1130 Inventory",
  },
  {
    value: "SHRINKAGE",
    label: "Shrinkage / Loss",
    direction: "negative",
    glHint: "Dr 5103 Inventory Shrinkage / Cr 1130 Inventory",
  },
  {
    value: "INTERNAL_USE",
    label: "Internal Use",
    direction: "negative",
    glHint: "Dr 6102 Operating Expense / Cr 1130 Inventory",
  },
  {
    value: "SAMPLE",
    label: "Marketing / Sample",
    direction: "negative",
    glHint: "Dr 6102 Operating Expense / Cr 1130 Inventory",
  },
  {
    value: "FOUND",
    label: "Found / Surplus",
    direction: "positive",
    glHint: "Dr 1130 Inventory / Cr 5103 Inventory Shrinkage",
  },
];

const ADJUSTMENT_TONE_OVERRIDES: Readonly<Record<string, ErpStatusBadgeTone>> = {
  PENDING_APPROVAL: "warning",
};

export function resolveAdjustmentStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, ADJUSTMENT_TONE_OVERRIDES);
}

export function resolveReasonBadgeTone(
  reasonCode: StockAdjustmentReasonCode,
): ErpStatusBadgeTone {
  switch (reasonCode) {
    case "FOUND":
      return "mint";
    case "INTERNAL_USE":
    case "SAMPLE":
      return "sky";
    case "DAMAGED":
    case "EXPIRED":
    case "SHRINKAGE":
      return "danger";
  }
}

export function resolveReasonMeta(reasonCode: StockAdjustmentReasonCode) {
  return (
    ADJUSTMENT_REASON_OPTIONS.find((item) => item.value === reasonCode) ??
    ADJUSTMENT_REASON_OPTIONS[0]
  );
}

export interface AdjustmentDetailSummary {
  lineCount: number;
  addedCount: number;
  reducedCount: number;
  totalAddedQty: number;
  totalReducedQty: number;
  netQtyDelta: number;
  absValueImpact: number;
  uomLabel: string;
}

export function summarizeAdjustment(
  adjustment: StockAdjustmentDto,
): AdjustmentDetailSummary {
  let addedCount = 0;
  let reducedCount = 0;
  let totalAddedQty = 0;
  let totalReducedQty = 0;
  let netQtyDelta = 0;
  let absValueImpact = 0;

  const uoms = new Set<string>();

  for (const line of adjustment.lines) {
    const qty = Number(line.qty_delta) || 0;
    const impact = Number(line.value_impact) || 0;
    if (qty > 0.0001) {
      addedCount += 1;
      totalAddedQty += qty;
    } else if (qty < -0.0001) {
      reducedCount += 1;
      totalReducedQty += Math.abs(qty);
    }
    netQtyDelta += qty;
    absValueImpact += Math.abs(impact);

    const uom = line.base_uom?.trim();
    if (uom) {
      uoms.add(uom);
    }
  }

  return {
    lineCount: adjustment.lines.length,
    addedCount,
    reducedCount,
    totalAddedQty,
    totalReducedQty,
    netQtyDelta,
    absValueImpact,
    uomLabel: uoms.size === 1 ? Array.from(uoms)[0]! : "units",
  };
}

export function formatSignedQtyDelta(qty: number): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(Math.abs(qty));
  if (Math.abs(qty) < 0.0001) return "0";
  return qty > 0 ? `+${formatted}` : `−${formatted}`;
}

export function matchesAdjustmentSearch(
  adj: StockAdjustmentDto,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (adj.adjustment_number.toLowerCase().includes(q)) return true;
  if (adj.reason_code.toLowerCase().includes(q)) return true;
  if ((adj.branch_name ?? "").toLowerCase().includes(q)) return true;
  if ((adj.created_by_name ?? "").toLowerCase().includes(q)) return true;
  if ((adj.notes ?? "").toLowerCase().includes(q)) return true;
  return adj.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(q) ||
      (line.product_name ?? "").toLowerCase().includes(q),
  );
}

export function matchesAdjustmentStatus(
  adj: StockAdjustmentDto,
  status: AdjustmentStatusFilter,
): boolean {
  return status === "ALL" || adj.status === status;
}
