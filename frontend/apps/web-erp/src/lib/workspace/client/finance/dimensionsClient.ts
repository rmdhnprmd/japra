import type { CostCenterDto, DepartmentDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "../helpers";

export function fetchCostCenters(params: {
  branch_id?: string | null;
  active_only?: boolean;
  center_type?: "COST_CENTER" | "PROFIT_CENTER";
} = {}): Promise<ApiResponse<{ data: CostCenterDto[] }>> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    active_only: params.active_only ? "true" : undefined,
    center_type: params.center_type,
  });
  return apiRequest<{ data: CostCenterDto[] }>(`/api/finance/cost-centers${qs}`, {
    method: "GET",
  });
}

export function createCostCenter(payload: {
  branch_id?: string | null;
  parent_id?: string | null;
  code: string;
  name: string;
  center_type?: "COST_CENTER" | "PROFIT_CENTER";
  description?: string | null;
  is_active?: boolean;
}): Promise<ApiResponse<{ data: CostCenterDto }>> {
  return postJson<{ data: CostCenterDto }>("/api/finance/cost-centers", payload);
}

export function updateCostCenter(
  costCenterId: string,
  payload: Partial<{
    branch_id: string | null;
    parent_id: string | null;
    code: string;
    name: string;
    center_type: "COST_CENTER" | "PROFIT_CENTER";
    description: string | null;
    is_active: boolean;
  }>,
): Promise<ApiResponse<{ data: CostCenterDto }>> {
  return patchJson<{ data: CostCenterDto }>(
    `/api/finance/cost-centers/${costCenterId}`,
    payload,
  );
}

export function deleteCostCenter(
  costCenterId: string,
): Promise<ApiResponse<{ message?: string; deleted_id?: string }>> {
  return deleteJson<{ message?: string; deleted_id?: string }>(
    `/api/finance/cost-centers/${costCenterId}`,
  );
}

export function fetchDepartments(params: {
  branch_id?: string | null;
  active_only?: boolean;
} = {}): Promise<ApiResponse<{ data: DepartmentDto[] }>> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    active_only: params.active_only ? "true" : undefined,
  });
  return apiRequest<{ data: DepartmentDto[] }>(`/api/finance/departments${qs}`, {
    method: "GET",
  });
}

export function createDepartment(payload: {
  branch_id?: string | null;
  parent_id?: string | null;
  code: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
}): Promise<ApiResponse<{ data: DepartmentDto }>> {
  return postJson<{ data: DepartmentDto }>("/api/finance/departments", payload);
}

export function updateDepartment(
  departmentId: string,
  payload: Partial<{
    branch_id: string | null;
    parent_id: string | null;
    code: string;
    name: string;
    description: string | null;
    is_active: boolean;
  }>,
): Promise<ApiResponse<{ data: DepartmentDto }>> {
  return patchJson<{ data: DepartmentDto }>(
    `/api/finance/departments/${departmentId}`,
    payload,
  );
}

export function deleteDepartment(
  departmentId: string,
): Promise<ApiResponse<{ message?: string; deleted_id?: string }>> {
  return deleteJson<{ message?: string; deleted_id?: string }>(
    `/api/finance/departments/${departmentId}`,
  );
}
