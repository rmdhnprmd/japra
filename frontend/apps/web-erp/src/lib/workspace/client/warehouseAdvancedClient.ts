import type {
  BatchAllocationResponse,
  BatchAllocationStrategy,
  BatchMovementRecord,
  BatchSourceType,
  BatchStatus,
  ExpiryAlertRecord,
  InventoryBatchRecord,
  WarehouseBinRecord,
  WarehouseOverviewDto,
} from "@japra/api-contract";
import { apiRequest } from "@/lib/apiClient";
import { buildQueryString, downloadCsvBlobFile } from "./helpers";

function unwrap<T>(res: { ok: boolean; status: number; data: T; error?: string }): T {
  if (!res.ok) {
    throw new Error(res.error || `Warehouse API request failed (${res.status})`);
  }
  return res.data;
}

function idempotencyHeaders(): Record<string, string> {
  const key =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return { "Idempotency-Key": key };
}

export async function fetchWarehouseOverview(branchId?: string): Promise<{ overview: WarehouseOverviewDto }> {
  const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return unwrap(await apiRequest<{ overview: WarehouseOverviewDto }>(`/api/inventory/warehouse/overview${qs}`));
}

export async function fetchWarehouseBins(branchId?: string): Promise<{ bins: WarehouseBinRecord[] }> {
  const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return unwrap(await apiRequest<{ bins: WarehouseBinRecord[] }>(`/api/inventory/warehouse/bins${qs}`));
}

export async function createWarehouseBin(payload: {
  branch_id: string;
  bin_code: string;
  name: string;
  zone?: string;
  aisle?: string;
  rack?: string;
  level?: string;
  capacity_qty?: number;
}): Promise<{ bin: WarehouseBinRecord }> {
  return unwrap(
    await apiRequest<{ bin: WarehouseBinRecord }>("/api/inventory/warehouse/bins", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function updateWarehouseBin(
  binId: string,
  payload: Partial<Pick<WarehouseBinRecord, "name" | "zone" | "aisle" | "rack" | "level" | "is_active">>,
): Promise<{ bin: WarehouseBinRecord }> {
  return unwrap(
    await apiRequest<{ bin: WarehouseBinRecord }>(`/api/inventory/warehouse/bins/${binId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  );
}

export async function fetchInventoryBatches(params?: {
  branch_id?: string;
  status?: string;
  search?: string;
}): Promise<{ batches: InventoryBatchRecord[] }> {
  const q = new URLSearchParams();
  if (params?.branch_id) q.set("branch_id", params.branch_id);
  if (params?.status) q.set("status", params.status);
  if (params?.search) q.set("search", params.search);
  const qs = q.toString() ? `?${q.toString()}` : "";
  return unwrap(await apiRequest<{ batches: InventoryBatchRecord[] }>(`/api/inventory/warehouse/batches${qs}`));
}

export async function receiveInventoryBatch(payload: {
  branch_id: string;
  product_id: string;
  bin_id?: string;
  batch_number: string;
  manufactured_date?: string;
  expiry_date?: string;
  qty: number;
  unit_cost?: number;
  source_type?: BatchSourceType;
  notes?: string;
}): Promise<{ batch: InventoryBatchRecord }> {
  return unwrap(
    await apiRequest<{ batch: InventoryBatchRecord }>("/api/inventory/warehouse/batches/receive", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function allocateInventoryBatches(payload: {
  branch_id: string;
  product_id: string;
  qty: number;
  strategy: BatchAllocationStrategy;
  dry_run?: boolean;
  notes?: string;
}): Promise<BatchAllocationResponse> {
  return unwrap(
    await apiRequest<BatchAllocationResponse>("/api/inventory/warehouse/batches/allocate", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function transferBatchBin(
  batchId: string,
  payload: { to_bin_id: string; notes?: string },
): Promise<{ batch: InventoryBatchRecord }> {
  return unwrap(
    await apiRequest<{ batch: InventoryBatchRecord }>(`/api/inventory/warehouse/batches/${batchId}/transfer-bin`, {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function updateBatchStatus(
  batchId: string,
  payload: { status: Exclude<BatchStatus, "DEPLETED">; notes?: string },
): Promise<{ batch: InventoryBatchRecord }> {
  return unwrap(
    await apiRequest<{ batch: InventoryBatchRecord }>(`/api/inventory/warehouse/batches/${batchId}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  );
}

export async function fetchExpiryAlerts(branchId?: string, days = 90): Promise<{ alerts: ExpiryAlertRecord[] }> {
  const q = new URLSearchParams({ days: String(days) });
  if (branchId) q.set("branch_id", branchId);
  return unwrap(await apiRequest<{ alerts: ExpiryAlertRecord[] }>(`/api/inventory/warehouse/expiry-alerts?${q.toString()}`));
}

export async function fetchBatchMovements(branchId?: string): Promise<{ movements: BatchMovementRecord[] }> {
  const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return unwrap(await apiRequest<{ movements: BatchMovementRecord[] }>(`/api/inventory/warehouse/movements${qs}`));
}

export function downloadWarehouseBinsCsv(params: {
  branch_id?: string;
  search?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/warehouse/bins/export${qs}`,
    "warehouse-bins.csv",
    "Failed to export Warehouse Bins CSV.",
  );
}

export function downloadWarehouseBatchesCsv(params: {
  branch_id?: string;
  status?: string;
  search?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/warehouse/batches/export${qs}`,
    "warehouse-batches.csv",
    "Failed to export Warehouse Batches CSV.",
  );
}

export function downloadWarehouseExpiryAlertsCsv(params: {
  branch_id?: string;
  days?: number;
  search?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/warehouse/expiry-alerts/export${qs}`,
    "warehouse-expiry-alerts.csv",
    "Failed to export Warehouse Expiry Alerts CSV.",
  );
}
