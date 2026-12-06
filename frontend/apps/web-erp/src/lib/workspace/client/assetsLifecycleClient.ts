import type {
  AssetApprovalDecisionPayload,
  AssetDepreciationPreviewResponse,
  AssetDepreciationRunRecord,
  AssetDisposalRecord,
  CreateDepreciationRunPayload,
  RequestAssetDisposalPayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export function fetchDepreciationPreview(params: {
  branch_id?: string;
  period_year_month?: string;
} = {}): Promise<ApiResponse<AssetDepreciationPreviewResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<AssetDepreciationPreviewResponse>(`/api/assets/depreciation/preview${qs}`, {
    method: "GET",
  });
}

export function fetchDepreciationRuns(params: {
  branch_id?: string;
} = {}): Promise<ApiResponse<{ runs: AssetDepreciationRunRecord[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ runs: AssetDepreciationRunRecord[] }>(`/api/assets/depreciation/runs${qs}`, {
    method: "GET",
  });
}

export function createDepreciationRun(
  payload: CreateDepreciationRunPayload,
): Promise<ApiResponse<{ run: AssetDepreciationRunRecord }>> {
  return postJson<{ run: AssetDepreciationRunRecord }>("/api/assets/depreciation/runs", payload);
}

export function verifyDepreciationRun(
  runId: string,
): Promise<ApiResponse<{ run: AssetDepreciationRunRecord }>> {
  return postJson<{ run: AssetDepreciationRunRecord }>(`/api/assets/depreciation/runs/${runId}/verify`, {});
}

export function escalateDepreciationRun(
  runId: string,
): Promise<
  ApiResponse<{
    run: AssetDepreciationRunRecord;
    approval_item_id: string;
    rule_code: string;
  }>
> {
  return postJson(`/api/assets/depreciation/runs/${runId}/escalate`, {});
}

export function decideDepreciationRun(
  runId: string,
  payload: AssetApprovalDecisionPayload,
): Promise<
  ApiResponse<{
    run: AssetDepreciationRunRecord;
    approval_status: string;
  }>
> {
  return postJson(`/api/assets/depreciation/runs/${runId}/decide`, payload);
}

export function requestAssetDisposal(
  assetId: string,
  payload: RequestAssetDisposalPayload,
): Promise<ApiResponse<{ disposal: AssetDisposalRecord }>> {
  return postJson<{ disposal: AssetDisposalRecord }>(`/api/assets/${assetId}/dispose`, payload);
}

export function verifyDisposalBookValue(
  disposalId: string,
  payload: { verification_notes?: string; auto_submit?: boolean; notes?: string } = {},
): Promise<
  ApiResponse<{
    disposal: AssetDisposalRecord;
    approval_item_id?: string;
    tier_level?: number;
    approval_status?: string;
    rule_code?: string | null;
  }>
> {
  return postJson(`/api/assets/disposals/${disposalId}/verify-book-value`, payload);
}

export function submitAssetDisposal(
  disposalId: string,
  payload: { notes?: string } = {},
): Promise<
  ApiResponse<{
    disposal: AssetDisposalRecord;
    approval_item_id: string;
    tier_level: number;
    approval_status: string;
    rule_code: string | null;
  }>
> {
  return postJson(`/api/assets/disposals/${disposalId}/submit`, payload);
}

export function decideAssetDisposal(
  disposalId: string,
  payload: AssetApprovalDecisionPayload,
): Promise<
  ApiResponse<{
    disposal: AssetDisposalRecord;
    approval_status: string;
    escalated: boolean;
  }>
> {
  return postJson(`/api/assets/disposals/${disposalId}/decide`, payload);
}
