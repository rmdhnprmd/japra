import type { StockOpnameDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

export type OpnameStatusFilter =
  | "ALL"
  | "IN_PROGRESS"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export const OPNAME_STATUS_TABS: ReadonlyArray<StatusLabelOption<OpnameStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "CANCELLED", label: "Cancelled" },
];

export type OpnameSortKey =
  | "opname_number"
  | "started_at"
  | "sku_count"
  | "net_variance"
  | "status";

export const OPNAME_SORT_DEFAULT_DIRS: Partial<Record<OpnameSortKey, ErpSortDir>> = {
  opname_number: "desc",
  started_at: "desc",
  sku_count: "desc",
  net_variance: "asc",
  status: "asc",
};

export const OPNAME_SESSION_NOTE_PRESETS = [
  "Monthly cycle count",
  "End-of-shift audit",
  "Spot variance check",
  "Pre-closing stocktake",
] as const;

const OPNAME_TONE_OVERRIDES: Readonly<Record<string, ErpStatusBadgeTone>> = {
  SUBMITTED: "warning",
  PENDING_APPROVAL: "warning",
};

const opnameQtyFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

export interface OpnameSessionMetrics {
  lineCount: number;
  discrepancyCount: number;
  matchedCount: number;
  surplusCount: number;
  shrinkageCount: number;
  netVarianceValue: number;
  absVarianceValue: number;
}


export function resolveOpnameStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, OPNAME_TONE_OVERRIDES);
}

export function formatOpnameQty(qty: number): string {
  return opnameQtyFormatter.format(qty);
}

export function formatSignedOpnameQty(qty: number): string {
  if (Math.abs(qty) < 0.0001) return "0";
  const formatted = opnameQtyFormatter.format(Math.abs(qty));
  return qty > 0 ? `+${formatted}` : `−${formatted}`;
}

export function summarizeOpname(opname: StockOpnameDto): OpnameSessionMetrics {
  let discrepancyCount = 0;
  let surplusCount = 0;
  let shrinkageCount = 0;
  let netVarianceValue = 0;
  let absVarianceValue = 0;

  for (const line of opname.lines) {
    const variance = line.adjustment_variance;
    if (Math.abs(variance) >= 0.0001) {
      discrepancyCount += 1;
      if (variance > 0) surplusCount += 1;
      else shrinkageCount += 1;
    }
    netVarianceValue += line.variance_value;
    absVarianceValue += Math.abs(line.variance_value);
  }

  return {
    lineCount: opname.lines.length,
    discrepancyCount,
    matchedCount: opname.lines.length - discrepancyCount,
    surplusCount,
    shrinkageCount,
    netVarianceValue: Math.round(netVarianceValue * 100) / 100,
    absVarianceValue: Math.round(absVarianceValue * 100) / 100,
  };
}


export function matchesOpnameStatusFilter(
  opname: StockOpnameDto,
  filter: OpnameStatusFilter,
): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "PENDING_APPROVAL":
      return opname.status === "PENDING_APPROVAL" || opname.status === "SUBMITTED";
    default:
      return opname.status === filter;
  }
}

export function matchesOpnameSearch(opname: StockOpnameDto, query: string): boolean {
  if (opname.opname_number.toLowerCase().includes(query)) return true;
  if ((opname.branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((opname.created_by_name ?? "").toLowerCase().includes(query)) return true;
  if ((opname.approved_by_name ?? "").toLowerCase().includes(query)) return true;
  if ((opname.notes ?? "").toLowerCase().includes(query)) return true;
  return opname.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query) ||
      (line.notes ?? "").toLowerCase().includes(query),
  );
}

function compareOpnameField(a: StockOpnameDto, b: StockOpnameDto, sortKey: OpnameSortKey): number {
  switch (sortKey) {
    case "opname_number":
      return a.opname_number.localeCompare(b.opname_number);
    case "started_at": {
      const aTime = a.started_at ? Date.parse(a.started_at) : 0;
      const bTime = b.started_at ? Date.parse(b.started_at) : 0;
      return aTime - bTime;
    }
    case "sku_count":
      return a.lines.length - b.lines.length;
    case "net_variance":
      return summarizeOpname(a).netVarianceValue - summarizeOpname(b).netVarianceValue;
    case "status":
      return a.status.localeCompare(b.status);
  }
}

export function sortOpnames(
  items: StockOpnameDto[],
  sortKey: OpnameSortKey | null,
  sortDir: ErpSortDir,
): StockOpnameDto[] {
  if (!sortKey) return items;
  const factor = sortDir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => compareOpnameField(a, b, sortKey) * factor);
}
