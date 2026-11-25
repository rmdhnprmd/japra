import type {
  BusinessUnitType,
  DeputyAssignmentListItemDto,
  MemberCredentialSlipDto,
  MembersIndexResponseDto,
  MfaSetupPayloadDto,
  MoveMemberPreviewDto,
  RoleEvaluationResultDto,
  RolesIndexResponseDto,
  RoleSummaryDto,
  StructuredBlockPayload,
  UnitsIndexResponseDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";

export function isStructuredBlockPayload(data: unknown): data is StructuredBlockPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.rule_code === "string" &&
    typeof obj.response_category === "string" &&
    typeof obj.user_message === "string" &&
    typeof obj.override_policy === "object"
  );
}

export function extractApiErrorMessage(data: unknown, fallback: string): string {
  if (isStructuredBlockPayload(data)) {
    return data.user_message;
  }
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim().length > 0) {
      return obj.message;
    }
    if (obj.errors && typeof obj.errors === "object") {
      const firstValue = Object.values(obj.errors as Record<string, unknown>)[0];
      if (Array.isArray(firstValue) && typeof firstValue[0] === "string") {
        return firstValue[0];
      }
    }
  }
  return fallback;
}

export async function fetchWorkspaceContext(): Promise<ApiResponse<WorkspaceContextDto>> {
  return apiRequest<WorkspaceContextDto>("/api/auth/me", { method: "GET" });
}

export async function logoutWorkspaceSession(): Promise<ApiResponse<{ status: string }>> {
  return apiRequest<{ status: string }>("/api/auth/logout", { method: "POST" });
}

// Units & Branches
export async function fetchUnitsAndBranches(): Promise<ApiResponse<UnitsIndexResponseDto>> {
  return apiRequest<UnitsIndexResponseDto>("/api/workspace/units", { method: "GET" });
}

export async function createBusinessUnit(payload: {
  name: string;
  unit_type: BusinessUnitType;
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/workspace/units", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateBusinessUnit(
  unitId: string,
  payload: { name?: string; status?: "ACTIVE" | "ARCHIVED" },
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/units/${unitId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function createBranch(payload: {
  business_unit_id: string;
  code: string;
  name: string;
  address?: string;
  phone_number?: string;
  timezone: string;
  tax_scheme?: string;
  active_modules?: string[];
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/workspace/branches", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateBranch(
  branchId: string,
  payload: {
    name?: string;
    address?: string;
    phone_number?: string;
    timezone?: string;
    tax_scheme?: string;
    active_modules?: string[];
    status?: "ACTIVE" | "ARCHIVED";
  },
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/branches/${branchId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// Roles & Permissions
export async function fetchRolesAndPermissions(): Promise<ApiResponse<RolesIndexResponseDto>> {
  return apiRequest<RolesIndexResponseDto>("/api/workspace/roles", { method: "GET" });
}

export async function duplicateBuiltInRole(payload: {
  base_role_code: string;
  name: string;
  permission_codes: string[];
}): Promise<ApiResponse<{ role?: RoleSummaryDto } & Record<string, unknown>>> {
  return apiRequest("/api/workspace/roles/duplicate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCustomRole(
  roleId: string,
  payload: { name?: string; permission_codes?: string[] },
): Promise<ApiResponse<{ role?: RoleSummaryDto } & Record<string, unknown>>> {
  return apiRequest(`/api/workspace/roles/${roleId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteCustomRole(roleId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/roles/${roleId}`, {
    method: "DELETE",
  });
}

// Members, Move User, & Deputies
export async function fetchMembers(): Promise<ApiResponse<MembersIndexResponseDto>> {
  return apiRequest<MembersIndexResponseDto>("/api/workspace/members", { method: "GET" });
}

export async function evaluateMemberRoles(payload: {
  role_ids?: string[];
  role_codes?: string[];
}): Promise<ApiResponse<RoleEvaluationResultDto>> {
  return apiRequest<RoleEvaluationResultDto>("/api/workspace/members/evaluate-roles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createMember(payload: {
  full_name: string;
  branch_id?: string | null;
  role_ids?: string[];
  role_codes?: string[];
  has_export_permission?: boolean;
  credential_method: "EMAIL" | "DIRECT_STAFF_ID";
  email?: string;
  staff_id?: string;
  username?: string;
  phone_number?: string;
  password: string;
  pos_pin?: string;
}): Promise<
  ApiResponse<
    {
      credential_slip?: MemberCredentialSlipDto;
      sod_evaluation?: RoleEvaluationResultDto;
    } & Record<string, unknown>
  >
> {
  return apiRequest("/api/workspace/members", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchMoveMemberPreview(memberId: string): Promise<ApiResponse<MoveMemberPreviewDto>> {
  return apiRequest<MoveMemberPreviewDto>(`/api/workspace/members/${memberId}/move-preview`, {
    method: "POST",
  });
}

export async function executeMoveMember(
  memberId: string,
  payload: {
    destination_branch_id: string;
    role_ids?: string[];
    online_pin: string;
  },
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/members/${memberId}/move`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deactivateMember(memberId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/members/${memberId}/deactivate`, {
    method: "POST",
  });
}

export async function fetchDeputies(): Promise<ApiResponse<{ deputies: DeputyAssignmentListItemDto[] }>> {
  return apiRequest<{ deputies: DeputyAssignmentListItemDto[] }>("/api/workspace/deputies", {
    method: "GET",
  });
}

export async function createDeputyAssignment(payload: {
  deputy_user_id: string;
  starts_at: string;
  ends_at: string;
  grant_payroll_final: boolean;
  grant_bank_settlement: boolean;
  online_pin: string;
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/workspace/deputies", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function revokeDeputyAssignment(deputyId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/deputies/${deputyId}`, {
    method: "DELETE",
  });
}

// Profile > Security
export async function updateProfilePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/profile/security/password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProfilePosPin(payload: {
  current_password: string;
  new_pos_pin: string;
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/profile/security/pos-pin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProfileOnlinePin(payload: {
  mode: "change" | "reset";
  current_pin?: string;
  current_password?: string;
  new_online_pin: string;
}): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/profile/security/online-pin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function setupProfileMfa(): Promise<ApiResponse<MfaSetupPayloadDto>> {
  return apiRequest<MfaSetupPayloadDto>("/api/profile/security/mfa/setup", {
    method: "POST",
  });
}

export async function enableProfileMfa(code: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/profile/security/mfa/enable", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

