import type { BusinessUnitType, UnitsIndexResponseDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { patchJson, postJson } from "./helpers";

export interface CreateBusinessUnitPayload {
  name: string;
  unit_type: BusinessUnitType;
}

export interface UpdateBusinessUnitPayload {
  name?: string;
  brand_name?: string | null;
  logo_data_url?: string | null;
  status?: "ACTIVE" | "ARCHIVED";
}

export interface UpdateWorkspaceProfilePayload {
  display_name?: string;
  logo_data_url?: string | null;
}

export interface UpdateLegalNamePayload {
  legal_name: string;
  online_pin: string;
  reason?: string;
}

export interface CreateBranchPayload {
  business_unit_id: string;
  code: string;
  name: string;
  address?: string;
  phone_number?: string;
  timezone: string;
  tax_scheme?: string;
  active_modules?: string[];
}

export interface UpdateBranchPayload {
  name?: string;
  address?: string | null;
  phone_number?: string | null;
  timezone?: string;
  tax_scheme?: string;
  active_modules?: string[];
  status?: "ACTIVE" | "ARCHIVED";
}

export async function updateWorkspaceProfile(
  payload: UpdateWorkspaceProfilePayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson("/api/workspace/profile", payload);
}

export async function updateWorkspaceLegalName(
  payload: UpdateLegalNamePayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson("/api/workspace/profile/legal-name", payload);
}

export async function fetchUnitsAndBranches(): Promise<ApiResponse<UnitsIndexResponseDto>> {
  return apiRequest<UnitsIndexResponseDto>("/api/workspace/units", { method: "GET" });
}

export async function createBusinessUnit(
  payload: CreateBusinessUnitPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/units", payload);
}

export async function updateBusinessUnit(
  unitId: string,
  payload: UpdateBusinessUnitPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson(`/api/workspace/units/${unitId}`, payload);
}

export async function createBranch(
  payload: CreateBranchPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/branches", payload);
}

export async function updateBranch(
  branchId: string,
  payload: UpdateBranchPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson(`/api/workspace/branches/${branchId}`, payload);
}
