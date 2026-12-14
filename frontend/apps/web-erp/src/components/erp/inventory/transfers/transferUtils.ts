import type { BranchTransferDto, BranchTransferLineDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

export type TransferStatusFilter =
  | "ALL"
  | "PENDING_APPROVAL"
  | "DRAFT"
  | "IN_TRANSIT"
  | "RECEIVED"
  | "RESOLVED"
  | "EXCEPTION";

export const TRANSFER_STATUS_TABS: ReadonlyArray<StatusLabelOption<TransferStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "DRAFT", label: "Draft" },
  { key: "IN_TRANSIT", label: "In Transit" },
  { key: "RECEIVED", label: "Received" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "EXCEPTION", label: "Shortage / Excess" },
];

export type TransferSortKey =
  | "transfer_number"
  | "created_at"
  | "route"
  | "items"
  | "value"
  | "status";

export const TRANSFER_SORT_DEFAULT_DIRS: Partial<Record<TransferSortKey, ErpSortDir>> = {
  transfer_number: "desc",
  created_at: "desc",
  route: "asc",
  items: "asc",
  value: "desc",
  status: "asc",
};

export const TRANSFER_TONE_OVERRIDES: Readonly<Record<string, ErpStatusBadgeTone>> = {
  DRAFT: "neutral",
  SHORTAGE_ESCALATED: "danger",
  OVER_RECEIVED: "danger",
};

export interface TransferPermissionContext {
  canMutate: boolean;
  currentUserId: string | null;
  currentBranchId: string | null;
  isTenantAdmin: boolean;
}

export interface TransferSummary {
  lineCount: number;
  primaryLine: BranchTransferLineDto | null;
  extraLineCount: number;
  requestedTotal: number;
  dispatchedTotal: number;
  receivedTotal: number;
  uomLabel: string;
  totalValue: number;
  hasDiscrepancy: boolean;
}


export function resolveTransferStatusTone(status: string): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, TRANSFER_TONE_OVERRIDES);
}

export function canDispatchTransfer(
  transfer: BranchTransferDto,
  ctx: TransferPermissionContext,
): boolean {
  return (
    ctx.canMutate &&
    transfer.status === "DRAFT" &&
    (ctx.isTenantAdmin || ctx.currentBranchId === transfer.origin_branch_id)
  );
}

export function canReceiveTransfer(
  transfer: BranchTransferDto,
  ctx: TransferPermissionContext,
): boolean {
  return (
    ctx.canMutate &&
    transfer.status === "IN_TRANSIT" &&
    (ctx.isTenantAdmin || ctx.currentBranchId === transfer.destination_branch_id) &&
    transfer.dispatched_by_id !== ctx.currentUserId
  );
}

export function summarizeTransfer(transfer: BranchTransferDto): TransferSummary {
  let requestedTotal = 0;
  let dispatchedTotal = 0;
  let receivedTotal = 0;
  let totalValue = 0;
  const uoms = new Set<string>();

  for (const line of transfer.lines) {
    requestedTotal += line.requested_qty;
    dispatchedTotal += line.dispatched_qty;
    receivedTotal += line.received_qty;
    const effectiveQty = line.dispatched_qty > 0 ? line.dispatched_qty : line.requested_qty;
    totalValue += effectiveQty * line.unit_cost_snapshot;
    if (line.base_uom?.trim()) {
      uoms.add(line.base_uom.trim());
    }
  }

  const uomLabel = uoms.size === 1 ? Array.from(uoms)[0] : "units";
  const hasDiscrepancy =
    transfer.status === "SHORTAGE_ESCALATED" ||
    transfer.status === "OVER_RECEIVED" ||
    (transfer.status === "RECEIVED" && receivedTotal !== dispatchedTotal);

  return {
    lineCount: transfer.lines.length,
    primaryLine: transfer.lines[0] ?? null,
    extraLineCount: Math.max(0, transfer.lines.length - 1),
    requestedTotal,
    dispatchedTotal,
    receivedTotal,
    uomLabel,
    totalValue: Math.round(totalValue * 100) / 100,
    hasDiscrepancy,
  };
}


export function matchesTransferStatusFilter(
  transfer: BranchTransferDto,
  filter: TransferStatusFilter,
): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "EXCEPTION":
      return transfer.status === "SHORTAGE_ESCALATED" || transfer.status === "OVER_RECEIVED";
    default:
      return transfer.status === filter;
  }
}

export function matchesTransferSearch(t: BranchTransferDto, query: string): boolean {
  if (t.transfer_number.toLowerCase().includes(query)) return true;
  if (t.transfer_scope.toLowerCase().includes(query)) return true;
  if ((t.origin_branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((t.destination_branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((t.notes ?? "").toLowerCase().includes(query)) return true;
  return t.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

function compareTransferField(
  a: BranchTransferDto,
  b: BranchTransferDto,
  sortKey: TransferSortKey,
): number {
  switch (sortKey) {
    case "transfer_number":
      return a.transfer_number.localeCompare(b.transfer_number);
    case "created_at": {
      const aTime = a.created_at ? Date.parse(a.created_at) : 0;
      const bTime = b.created_at ? Date.parse(b.created_at) : 0;
      return aTime - bTime;
    }
    case "route": {
      const aRoute = `${a.origin_branch_name ?? ""} -> ${a.destination_branch_name ?? ""}`;
      const bRoute = `${b.origin_branch_name ?? ""} -> ${b.destination_branch_name ?? ""}`;
      return aRoute.localeCompare(bRoute);
    }
    case "items": {
      const aLabel = a.lines[0]?.product_name ?? a.lines[0]?.sku ?? "";
      const bLabel = b.lines[0]?.product_name ?? b.lines[0]?.sku ?? "";
      return aLabel.localeCompare(bLabel);
    }
    case "value":
      return summarizeTransfer(a).totalValue - summarizeTransfer(b).totalValue;
    case "status":
      return a.status.localeCompare(b.status);
  }
}

export function sortTransfers(
  items: BranchTransferDto[],
  sortKey: TransferSortKey | null,
  sortDir: ErpSortDir,
): BranchTransferDto[] {
  if (!sortKey) return items;
  const factor = sortDir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => compareTransferField(a, b, sortKey) * factor);
}
