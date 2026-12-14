import type {
  DeputyAssignmentListItemDto,
  MemberCredentialSlipDto,
  MembersIndexResponseDto,
  MoveMemberPreviewDto,
  RoleEvaluationResultDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { patchJson, postJson } from "./helpers";

export interface UpdateMemberPayload {
  full_name?: string;
  email?: string;
  phone_number?: string | null;
  has_export_permission?: boolean;
  role_ids?: string[];
  role_codes?: string[];
  /**
   * Required by the backend (422 BRANCH_ASSIGNMENT_REQUIRED) when a branchless
   * member (e.g. a former Co-Admin) receives branch operational roles.
   */
  branch_id?: string | null;
}

export interface EvaluateMemberRolesPayload {
  role_ids?: string[];
  role_codes?: string[];
}

export interface CreateMemberPayload {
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
}

export type CreateMemberResponse = {
  credential_slip?: MemberCredentialSlipDto;
  sod_evaluation?: RoleEvaluationResultDto;
} & Record<string, unknown>;

export interface ExecuteMoveMemberPayload {
  destination_branch_id: string;
  role_ids?: string[];
  online_pin: string;
}

export interface CreateDeputyAssignmentPayload {
  deputy_user_id: string;
  starts_at: string;
  ends_at: string;
  grant_payroll_final: boolean;
  grant_bank_settlement: boolean;
  online_pin: string;
}

export async function fetchMembers(): Promise<ApiResponse<MembersIndexResponseDto>> {
  return apiRequest<MembersIndexResponseDto>("/api/workspace/members", { method: "GET" });
}

export async function evaluateMemberRoles(
  payload: EvaluateMemberRolesPayload,
): Promise<ApiResponse<RoleEvaluationResultDto>> {
  return postJson<RoleEvaluationResultDto>("/api/workspace/members/evaluate-roles", payload);
}

export async function createMember(payload: CreateMemberPayload): Promise<ApiResponse<CreateMemberResponse>> {
  return postJson<CreateMemberResponse>("/api/workspace/members", payload);
}

export async function updateMember(
  memberId: string,
  payload: UpdateMemberPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson(`/api/workspace/members/${memberId}`, payload);
}

export async function fetchMoveMemberPreview(memberId: string): Promise<ApiResponse<MoveMemberPreviewDto>> {
  return postJson<MoveMemberPreviewDto>(`/api/workspace/members/${memberId}/move-preview`);
}

export async function executeMoveMember(
  memberId: string,
  payload: ExecuteMoveMemberPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson(`/api/workspace/members/${memberId}/move`, payload);
}

export async function deactivateMember(memberId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson(`/api/workspace/members/${memberId}/deactivate`);
}

export async function fetchDeputies(): Promise<ApiResponse<{ deputies: DeputyAssignmentListItemDto[] }>> {
  return apiRequest<{ deputies: DeputyAssignmentListItemDto[] }>("/api/workspace/deputies", {
    method: "GET",
  });
}

export async function createDeputyAssignment(
  payload: CreateDeputyAssignmentPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/deputies", payload);
}

export async function revokeDeputyAssignment(deputyId: string): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/api/workspace/deputies/${deputyId}`, { method: "DELETE" });
}
