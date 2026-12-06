import type {
  ActivityLogPageDto,
  ControlsOverviewDto,
  DashboardSummaryDto,
  SodProfile,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "./helpers";

export interface UpdateApprovalRulePayload {
  manager_limit: number;
  hard_cap: number;
  branch_sla_business_days?: number;
  ta_sla_business_days?: number;
  online_pin?: string;
}

export interface UpdateSodProfilePayload {
  target_profile: SodProfile;
  online_pin?: string;
  reason?: string;
}

export interface AuditorEmailPayload {
  auditor_email: string;
  online_pin?: string;
}

export interface ActivityLogsQueryParams {
  cursor?: string | null;
  limit?: number;
  event_type?: string;
  rule_code?: string;
  branch_id?: string;
  search?: string;
}

export interface ActivityLogExportParams {
  event_type?: string;
  rule_code?: string;
  branch_id?: string;
}

export async function fetchControlsOverview(): Promise<ApiResponse<ControlsOverviewDto>> {
  return apiRequest<ControlsOverviewDto>("/api/workspace/controls", { method: "GET" });
}

export async function updateApprovalRule(
  ruleId: string,
  payload: UpdateApprovalRulePayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson(`/api/workspace/controls/approval-rules/${ruleId}`, payload);
}

export async function updateSodProfile(
  payload: UpdateSodProfilePayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/controls/sod-profile", payload);
}

export async function toggleSingleOwnerOverride(enabled: boolean): Promise<ApiResponse<Record<string, unknown>>> {
  return patchJson("/api/workspace/controls/single-owner-override", { enabled });
}

export async function registerOrRotateAuditorEmail(
  payload: AuditorEmailPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/controls/auditor-email", payload);
}

export async function verifyAuditorEmailCode(code: string): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/controls/auditor-email/verify", { code });
}

export async function cancelAuditorEmailRotation(): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/workspace/controls/auditor-email/cancel-rotation");
}

export async function fetchActivityLogs(params?: ActivityLogsQueryParams): Promise<ApiResponse<ActivityLogPageDto>> {
  const suffix = buildQueryString({
    cursor: params?.cursor,
    limit: params?.limit,
    event_type: params?.event_type,
    rule_code: params?.rule_code,
    branch_id: params?.branch_id,
    search: params?.search,
  });
  return apiRequest<ActivityLogPageDto>(`/api/workspace/activity-logs${suffix}`, { method: "GET" });
}

export function buildActivityLogExportUrl(params?: ActivityLogExportParams): string {
  const suffix = buildQueryString({
    event_type: params?.event_type,
    rule_code: params?.rule_code,
    branch_id: params?.branch_id,
  });
  return `/api/workspace/activity-logs/export${suffix}`;
}

export async function fetchDashboardSummary(branchId?: string | null): Promise<ApiResponse<DashboardSummaryDto>> {
  const suffix = branchId && branchId !== "ALL" ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  return apiRequest<DashboardSummaryDto>(`/api/dashboard/summary${suffix}`, { method: "GET" });
}

export interface UpsertMonthlySalesTargetsPayload {
  year_month: string;
  targets: Array<{
    branch_id: string;
    target_amount: number;
    notes?: string | null;
  }>;
}

export async function upsertMonthlySalesTargets(
  payload: UpsertMonthlySalesTargetsPayload,
): Promise<ApiResponse<{ year_month: string; updated_count: number }>> {
  return apiRequest<{ year_month: string; updated_count: number }>("/api/workspace/sales-targets", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
