import type {
  ManufacturingBomRecord,
  ManufacturingBomStatus,
  ManufacturingWorkOrderDetailRecord,
  ManufacturingWorkOrdersOverviewResponse,
} from "@japra/api-contract";
import { apiRequest } from "../../apiClient";

async function unwrap<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiRequest<T & { message?: string; error?: string }>(path, init);
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? `Request failed (${res.status})`);
  }
  return res.data;
}

export function fetchManufacturingBoms(branchId?: string): Promise<{ boms: ManufacturingBomRecord[] }> {
  const qs = branchId && branchId !== "ALL" ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return unwrap<{ boms: ManufacturingBomRecord[] }>(`/api/manufacturing/boms${qs}`);
}

export function createManufacturingBom(payload: {
  branch_id: string;
  bom_code: string;
  name: string;
  finished_product_id: string;
  output_qty: number;
  standard_overhead_cost?: number;
  standard_labor_cost?: number;
  notes?: string;
  items: Array<{ component_product_id: string; qty_required: number; scrap_pct?: number }>;
}): Promise<{ bom: ManufacturingBomRecord }> {
  return unwrap("/api/manufacturing/boms", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateManufacturingBom(
  bomId: string,
  payload: { status?: ManufacturingBomStatus; standard_overhead_cost?: number; standard_labor_cost?: number },
): Promise<{ bom: ManufacturingBomRecord }> {
  return unwrap(`/api/manufacturing/boms/${bomId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchWorkOrders(branchId?: string): Promise<ManufacturingWorkOrdersOverviewResponse> {
  const qs = branchId && branchId !== "ALL" ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return unwrap<ManufacturingWorkOrdersOverviewResponse>(`/api/manufacturing/work-orders${qs}`);
}

export function fetchWorkOrderDetail(woId: string): Promise<{ work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap(`/api/manufacturing/work-orders/${woId}`);
}

export function createWorkOrder(payload: {
  branch_id?: string;
  bom_id: string;
  planned_qty: number;
  scheduled_date?: string;
  notes?: string;
}): Promise<{ work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap("/api/manufacturing/work-orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function releaseWorkOrder(woId: string): Promise<{ work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap(`/api/manufacturing/work-orders/${woId}/release`, { method: "POST" });
}

export function cancelWorkOrder(woId: string): Promise<{ work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap(`/api/manufacturing/work-orders/${woId}/cancel`, { method: "POST" });
}

export function consumeWorkOrderMaterials(
  woId: string,
  lines: Array<{ component_product_id: string; qty: number }>,
): Promise<{ journal_entry_id: string | null; work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap(`/api/manufacturing/work-orders/${woId}/consume`, {
    method: "POST",
    body: JSON.stringify({ lines }),
  });
}

export function receiveWorkOrderOutput(
  woId: string,
  payload: {
    good_qty: number;
    scrap_qty?: number;
    overhead_cost?: number;
    labor_cost?: number;
    complete_work_order?: boolean;
  },
): Promise<{ journal_entry_id: string | null; unit_cost: number; work_order: ManufacturingWorkOrderDetailRecord }> {
  return unwrap(`/api/manufacturing/work-orders/${woId}/receive-output`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
