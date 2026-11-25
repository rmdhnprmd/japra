import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { patchJson, postJson } from "./helpers";

export interface DuplicateBuiltInRolePayload {
  base_role_code: string;
  name: string;
  permission_codes: string[];
}

export interface UpdateCustomRolePayload {
  name?: string;
  permission_codes?: string[];
}

type RoleMutationResponse = { role?: RoleSummaryDto } & Record<string, unknown>;

export async function fetchRolesAndPermissions(): Promise<ApiResponse<RolesIndexResponseDto>> {
  return apiRequest<RolesIndexResponseDto>("/api/workspace/roles", { method: "GET" });
}

export async function duplicateBuiltInRole(
  payload: DuplicateBuiltInRolePayload,
): Promise<ApiResponse<RoleMutationResponse>> {
  return postJson<RoleMutationResponse>("/api/workspace/roles/duplicate", payload);
}

export async function updateCustomRole(
  roleId: string,
  payload: UpdateCustomRolePayload,
): Promise<ApiResponse<RoleMutationResponse>> {
  return patchJson<RoleMutationResponse>(`/api/workspace/roles/${roleId}`, payload);
}

export async function deleteCustomRole(roleId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/roles/${roleId}`, { method: "DELETE" });
}
