import type {
  AssetDualBookResponse,
  AssetFiscalReconciliationResponse,
  AssetMaintenanceScheduleRecord,
  AssetMaintenanceTicketRecord,
  AssetsOverviewResponse,
  AssetTagPayload,
  CreateAssetSchedulePayload,
  CreateAssetTicketPayload,
  CreateFixedAssetPayload,
  FixedAssetDetailResponse,
  AssetApprovalDecisionPayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, downloadCsvBlobFile, patchJson, postJson } from "./helpers";

export function fetchAssetsOverview(params: {
  branch_id?: string;
  status?: string;
  category?: string;
  q?: string;
} = {}): Promise<ApiResponse<AssetsOverviewResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<AssetsOverviewResponse>(`/api/assets${qs}`, { method: "GET" });
}

export function fetchFixedAssetDetail(assetId: string): Promise<ApiResponse<FixedAssetDetailResponse>> {
  return apiRequest<FixedAssetDetailResponse>(`/api/assets/${assetId}`, { method: "GET" });
}

export function fetchAssetDualBook(assetId: string): Promise<ApiResponse<AssetDualBookResponse>> {
  return apiRequest<AssetDualBookResponse>(`/api/assets/${assetId}/dual-book`, { method: "GET" });
}

export function fetchFiscalReconciliation(params: {
  branch_id?: string;
  fiscal_year?: number;
} = {}): Promise<ApiResponse<AssetFiscalReconciliationResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<AssetFiscalReconciliationResponse>(`/api/assets/fiscal/reconciliation${qs}`, {
    method: "GET",
  });
}

export function downloadFiscalReconciliationCsv(params: {
  branch_id?: string;
  fiscal_year?: number;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  const year = params.fiscal_year ?? new Date().getFullYear();
  return downloadCsvBlobFile(
    `/api/assets/fiscal/reconciliation/export${qs}`,
    `rekonsiliasi-penyusutan-fiskal-${year}.csv`,
    "Failed to export fiscal depreciation reconciliation CSV.",
  );
}

export function fetchAssetTag(assetId: string): Promise<ApiResponse<{ tag_payload: AssetTagPayload }>> {
  return apiRequest<{ tag_payload: AssetTagPayload }>(`/api/assets/${assetId}/tag`, { method: "GET" });
}

export function scanAssetByTag(
  tagCode: string,
  branchId?: string,
): Promise<ApiResponse<FixedAssetDetailResponse>> {
  const qs = buildQueryString(branchId ? { branch_id: branchId } : {});
  return apiRequest<FixedAssetDetailResponse>(
    `/api/assets/scan/${encodeURIComponent(tagCode.trim())}${qs}`,
    { method: "GET" },
  );
}

export function createFixedAsset(
  payload: CreateFixedAssetPayload,
): Promise<ApiResponse<FixedAssetDetailResponse>> {
  return postJson<FixedAssetDetailResponse>("/api/assets", payload);
}

export function updateFixedAsset(
  assetId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<FixedAssetDetailResponse>> {
  return patchJson<FixedAssetDetailResponse>(`/api/assets/${assetId}`, payload);
}

export function activateFixedAsset(
  assetId: string,
  payload: { in_service_date?: string } = {},
): Promise<ApiResponse<FixedAssetDetailResponse>> {
  return postJson<FixedAssetDetailResponse>(`/api/assets/${assetId}/activate`, payload);
}

export function createAssetSchedule(
  payload: CreateAssetSchedulePayload,
): Promise<ApiResponse<{ schedule: AssetMaintenanceScheduleRecord }>> {
  return postJson<{ schedule: AssetMaintenanceScheduleRecord }>("/api/assets/maintenance/schedules", payload);
}

export function updateAssetSchedule(
  scheduleId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<{ schedule: AssetMaintenanceScheduleRecord }>> {
  return patchJson<{ schedule: AssetMaintenanceScheduleRecord }>(
    `/api/assets/maintenance/schedules/${scheduleId}`,
    payload,
  );
}

export function createMaintenanceTicket(
  payload: CreateAssetTicketPayload,
): Promise<ApiResponse<{ ticket: AssetMaintenanceTicketRecord }>> {
  return postJson<{ ticket: AssetMaintenanceTicketRecord }>("/api/assets/maintenance/tickets", payload);
}

export function submitMaintenanceTicket(
  ticketId: string,
  payload: { estimated_cost?: number; notes?: string } = {},
): Promise<
  ApiResponse<{
    ticket: AssetMaintenanceTicketRecord;
    approval_item_id: string;
    tier_level: number;
    approval_status: string;
    rule_code: string | null;
  }>
> {
  return postJson(`/api/assets/maintenance/tickets/${ticketId}/submit`, payload);
}

export function decideMaintenanceTicket(
  ticketId: string,
  payload: AssetApprovalDecisionPayload,
): Promise<
  ApiResponse<{
    ticket: AssetMaintenanceTicketRecord;
    approval_status: string;
    escalated: boolean;
  }>
> {
  return postJson(`/api/assets/maintenance/tickets/${ticketId}/decide`, payload);
}

export function completeMaintenanceTicket(
  ticketId: string,
  payload: {
    actual_cost?: number;
    completed_date?: string;
    settlement_coa_code?: "1101" | "1102" | "2101";
    notes?: string;
  },
): Promise<ApiResponse<{ ticket: AssetMaintenanceTicketRecord }>> {
  return postJson<{ ticket: AssetMaintenanceTicketRecord }>(
    `/api/assets/maintenance/tickets/${ticketId}/complete`,
    payload,
  );
}

export function cancelMaintenanceTicket(
  ticketId: string,
): Promise<ApiResponse<{ ticket: AssetMaintenanceTicketRecord }>> {
  return postJson<{ ticket: AssetMaintenanceTicketRecord }>(
    `/api/assets/maintenance/tickets/${ticketId}/cancel`,
    {},
  );
}
