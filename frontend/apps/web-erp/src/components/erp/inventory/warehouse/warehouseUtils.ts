import type {
  BatchSourceType,
  BatchStatus,
  ExpiryAlertRecord,
  ExpiryAlertSeverity,
  InventoryBatchRecord,
  PaginationMetaDto,
  WarehouseBinRecord,
} from "@japra/api-contract";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

export type WarehouseTab = "batches" | "bins" | "expiry";
export type WarehouseCreateMode = "batch" | "bin";

export type BatchSortKey = "batch_number" | "product" | "expiry_date" | "qty_on_hand" | "status";
export type BinSortKey =
  | "bin_code"
  | "name"
  | "active_batch_count"
  | "total_qty_on_hand"
  | "is_active";
export type ExpirySortKey =
  | "severity"
  | "batch_number"
  | "product"
  | "expiry_date"
  | "days_remaining"
  | "qty_on_hand";

export const BATCH_SORT_DEFAULT_DIRS: Partial<Record<BatchSortKey, ErpSortDir>> = {
  batch_number: "asc",
  product: "asc",
  expiry_date: "asc",
  qty_on_hand: "desc",
  status: "asc",
};

export const BIN_SORT_DEFAULT_DIRS: Partial<Record<BinSortKey, ErpSortDir>> = {
  bin_code: "asc",
  name: "asc",
  active_batch_count: "desc",
  total_qty_on_hand: "desc",
  is_active: "desc",
};

export const EXPIRY_SORT_DEFAULT_DIRS: Partial<Record<ExpirySortKey, ErpSortDir>> = {
  severity: "asc",
  batch_number: "asc",
  product: "asc",
  expiry_date: "asc",
  days_remaining: "asc",
  qty_on_hand: "desc",
};

export const BATCH_SOURCE_OPTIONS: ReadonlyArray<{ value: BatchSourceType; label: string }> = [
  { value: "MANUAL", label: "Manual Receipt" },
  { value: "GRN", label: "Goods Received Note (GRN)" },
  { value: "MFG_FG", label: "Manufacturing Finished Goods" },
  { value: "TRANSFER_IN", label: "Branch Transfer In" },
];

export function parseWarehouseTab(raw: string | null): WarehouseTab {
  if (raw === "bins" || raw === "expiry") return raw;
  return "batches";
}

export function parseWarehouseCreateMode(raw: string | null): WarehouseCreateMode {
  return raw === "bin" ? "bin" : "batch";
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

export function matchesBatchSearch(batch: InventoryBatchRecord, query: string): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  return [
    batch.batch_number,
    batch.product_name,
    batch.product_sku,
    batch.branch_name,
    batch.bin_code ?? "",
    batch.status,
  ].some((value) => value.toLowerCase().includes(q));
}

export function matchesBinSearch(bin: WarehouseBinRecord, query: string): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  return [
    bin.bin_code,
    bin.name,
    bin.branch_name ?? "",
    bin.zone ?? "",
    bin.aisle ?? "",
    bin.rack ?? "",
    bin.level ?? "",
  ].some((value) => value.toLowerCase().includes(q));
}

export function matchesExpirySearch(alert: ExpiryAlertRecord, query: string): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  return [
    alert.batch_number,
    alert.product_name,
    alert.product_sku,
    alert.branch_name,
    alert.bin_code ?? "",
    alert.severity,
  ].some((value) => value.toLowerCase().includes(q));
}

function compareStrings(a: string, b: string, dir: ErpSortDir): number {
  const cmp = a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  return dir === "asc" ? cmp : -cmp;
}

function compareNumbers(a: number, b: number, dir: ErpSortDir): number {
  return dir === "asc" ? a - b : b - a;
}

function compareNullableDates(a: string | null, b: string | null, dir: ErpSortDir): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return compareStrings(a, b, dir);
}

export function sortBatches(
  items: InventoryBatchRecord[],
  sortKey: BatchSortKey | null,
  sortDir: ErpSortDir,
): InventoryBatchRecord[] {
  if (!sortKey) return items;
  return [...items].sort((a, b) => {
    switch (sortKey) {
      case "batch_number":
        return compareStrings(a.batch_number, b.batch_number, sortDir);
      case "product":
        return compareStrings(a.product_name, b.product_name, sortDir);
      case "expiry_date":
        return compareNullableDates(a.expiry_date, b.expiry_date, sortDir);
      case "qty_on_hand":
        return compareNumbers(Number(a.qty_on_hand), Number(b.qty_on_hand), sortDir);
      case "status":
        return compareStrings(a.status, b.status, sortDir);
    }
  });
}

export function sortBins(
  items: WarehouseBinRecord[],
  sortKey: BinSortKey | null,
  sortDir: ErpSortDir,
): WarehouseBinRecord[] {
  if (!sortKey) return items;
  return [...items].sort((a, b) => {
    switch (sortKey) {
      case "bin_code":
        return compareStrings(a.bin_code, b.bin_code, sortDir);
      case "name":
        return compareStrings(a.name, b.name, sortDir);
      case "active_batch_count":
        return compareNumbers(a.active_batch_count ?? 0, b.active_batch_count ?? 0, sortDir);
      case "total_qty_on_hand":
        return compareNumbers(
          Number(a.total_qty_on_hand ?? 0),
          Number(b.total_qty_on_hand ?? 0),
          sortDir,
        );
      case "is_active":
        return compareNumbers(a.is_active ? 1 : 0, b.is_active ? 1 : 0, sortDir);
    }
  });
}

const SEVERITY_RANK: Record<ExpiryAlertSeverity, number> = {
  EXPIRED: 0,
  CRITICAL_30D: 1,
  WARNING: 2,
};

export function sortExpiryAlerts(
  items: ExpiryAlertRecord[],
  sortKey: ExpirySortKey | null,
  sortDir: ErpSortDir,
): ExpiryAlertRecord[] {
  if (!sortKey) return items;
  return [...items].sort((a, b) => {
    switch (sortKey) {
      case "severity":
        return compareNumbers(SEVERITY_RANK[a.severity], SEVERITY_RANK[b.severity], sortDir);
      case "batch_number":
        return compareStrings(a.batch_number, b.batch_number, sortDir);
      case "product":
        return compareStrings(a.product_name, b.product_name, sortDir);
      case "expiry_date":
        return compareStrings(a.expiry_date, b.expiry_date, sortDir);
      case "days_remaining":
        return compareNumbers(a.days_remaining, b.days_remaining, sortDir);
      case "qty_on_hand":
        return compareNumbers(Number(a.qty_on_hand), Number(b.qty_on_hand), sortDir);
    }
  });
}

export function formatBinCoordinates(
  bin: Pick<WarehouseBinRecord, "zone" | "aisle" | "rack" | "level">,
): string {
  const parts = [bin.zone, bin.aisle, bin.rack, bin.level].filter(
    (part): part is string => Boolean(part && part.trim()),
  );
  return parts.length > 0 ? parts.join(" / ") : "—";
}

export function resolveBatchStatusTone(status: BatchStatus) {
  return resolveErpStatusTone(status, {
    QUARANTINE: "warning",
    DEPLETED: "neutral",
  });
}

export function resolveExpirySeverityTone(severity: ExpiryAlertSeverity) {
  return resolveErpStatusTone(severity, {
    CRITICAL_30D: "warning",
    WARNING: "sky",
  });
}

export function paginateSlice<T>(
  items: T[],
  page: number,
  perPage: number,
): { paged: T[]; meta: PaginationMetaDto | null } {
  const total = items.length;
  if (total === 0) {
    return { paged: [], meta: null };
  }
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const offset = (currentPage - 1) * perPage;
  const paged = items.slice(offset, offset + perPage);
  return {
    paged,
    meta: {
      total,
      per_page: perPage,
      current_page: currentPage,
      last_page: lastPage,
      from: offset + 1,
      to: offset + paged.length,
      has_more: currentPage < lastPage,
    },
  };
}
