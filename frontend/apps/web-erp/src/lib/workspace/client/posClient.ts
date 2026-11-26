import type {
  PosAnomalyAuditDto,
  PosAnomalyResolution,
  PosDeviceDto,
  PosOpnameReviewDto,
  PosOrderDto,
  PosPairDeviceResultDto,
  PosQuarantinedBatchDto,
  PosQuarantineDecision,
  PosQuotaLeaseDto,
  PosRefundDto,
  PosReturnCondition,
  PosShiftDto,
  PosSyncBatchSummaryDto,
  PosSyncFailedItemDto,
  PosSyncResolutionAction,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export function issuePosHandoffTicket(): Promise<
  ApiResponse<{
    handoff_code: string;
    expires_in_seconds: number;
    redirect_url: string;
  }>
> {
  return postJson("/api/auth/pos-handoff");
}

export function fetchPosDevices(branchId?: string | null): Promise<
  ApiResponse<{
    data: PosDeviceDto[];
    meta: {
      max_pos_devices_per_branch: number | null;
      subscription_tier: string;
      xendit_enabled: boolean;
    };
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/devices${qs}`, { method: "GET" });
}

export function pairPosDevice(payload: {
  branch_id?: string | null;
  device_name: string;
  device_fingerprint: string;
  device_public_key: string;
  app_version?: string;
  manager_pin?: string;
  online_pin?: string;
}): Promise<ApiResponse<{ data: PosPairDeviceResultDto }>> {
  return postJson("/api/pos/devices/pair", payload);
}

export function provisionPosSandbox(branchId?: string | null): Promise<
  ApiResponse<{
    data: { device: PosDeviceDto; quota_lease: PosQuotaLeaseDto };
  }>
> {
  return postJson("/api/pos/devices/sandbox", branchId ? { branch_id: branchId } : {});
}

export function rotatePosDeviceEoek(
  deviceId: string,
): Promise<ApiResponse<{ data: { device: PosDeviceDto; eoek: string } }>> {
  return postJson(`/api/pos/devices/${deviceId}/rotate-eoek`);
}

export function forceDecommissionPosDevice(
  deviceId: string,
  payload: { online_pin: string; reason: string; expected_unreconciled_cash?: number },
): Promise<ApiResponse<{ data: { device: PosDeviceDto; adhoc_opname_id: string } }>> {
  return postJson(`/api/pos/devices/${deviceId}/force-decommission`, payload);
}

export function forceClosePosDeviceShift(
  deviceId: string,
  payload: {
    actual_closing_cash: number;
    variance_resolution?: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
    notes?: string;
  },
): Promise<ApiResponse<{ data: PosShiftDto; approval_item_id: string | null }>> {
  return postJson(`/api/pos/devices/${deviceId}/force-close-shift`, payload);
}

export function fetchPosShifts(
  branchId?: string | null,
  status?: string | null,
): Promise<ApiResponse<{ data: PosShiftDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId, status: status ?? undefined });
  return apiRequest(`/api/pos/shifts${qs}`, { method: "GET" });
}

export function fetchPosOrders(params?: {
  branch_id?: string | null;
  pos_shift_id?: string | null;
  search?: string | null;
}): Promise<ApiResponse<{ data: PosOrderDto[] }>> {
  const qs = buildQueryString({
    branch_id: params?.branch_id,
    pos_shift_id: params?.pos_shift_id,
    search: params?.search,
  });
  return apiRequest(`/api/pos/orders${qs}`, { method: "GET" });
}

export function fetchPosRefunds(
  branchId?: string | null,
): Promise<ApiResponse<{ data: PosRefundDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/refunds${qs}`, { method: "GET" });
}

export function submitPosCrossShiftRefund(payload: {
  pos_order_id: string;
  refund_method?: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
  reason: string;
  lines: Array<{
    pos_order_line_id: string;
    qty: number;
    return_condition: PosReturnCondition;
  }>;
}): Promise<ApiResponse<{ data: PosRefundDto; approval_item_id: string }>> {
  return postJson("/api/pos/refunds", payload);
}

export function fetchPosSyncInbox(branchId?: string | null): Promise<
  ApiResponse<{
    data: { batches: PosSyncBatchSummaryDto[]; failed_items: PosSyncFailedItemDto[] };
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/sync/inbox${qs}`, { method: "GET" });
}

export function resolvePosSyncFailedItem(
  itemId: string,
  payload: {
    resolution_action: PosSyncResolutionAction;
    line_mappings?: Array<{ product_id?: string; sku?: string; uom_name?: string }>;
    notes?: string;
  },
): Promise<
  ApiResponse<{
    data: PosSyncFailedItemDto;
    approval_item_id?: string | null;
    adhoc_opname_id?: string | null;
  }>
> {
  return postJson(`/api/pos/sync/failed-items/${itemId}/resolve`, payload);
}

export function fetchPosAnomalies(
  branchId?: string | null,
): Promise<ApiResponse<{ data: PosAnomalyAuditDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/anomalies${qs}`, { method: "GET" });
}

export function resolvePosAnomaly(
  auditId: string,
  payload: { resolution: PosAnomalyResolution; notes?: string },
): Promise<ApiResponse<{ data: PosAnomalyAuditDto }>> {
  return postJson(`/api/pos/anomalies/${auditId}/resolve`, payload);
}

export function fetchPosOpnameReviews(
  branchId?: string | null,
): Promise<ApiResponse<{ data: PosOpnameReviewDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/opname-reviews${qs}`, { method: "GET" });
}

export function resolvePosOpnameReview(
  reviewId: string,
  payload: { decision: "ACCEPTED_NET_ZERO" | "ADJUSTMENT_POSTED"; notes?: string },
): Promise<ApiResponse<{ data: PosOpnameReviewDto }>> {
  return postJson(`/api/pos/opname-reviews/${reviewId}/resolve`, payload);
}

export function importPosBackup(payload: {
  device_id: string;
  quarantine_batch_id?: string;
  backup_content: string;
  notes?: string;
}): Promise<
  ApiResponse<{
    data: PosQuarantinedBatchDto;
    imported_items: number;
    duplicate_skipped: number;
    envelope_verified: boolean;
  }>
> {
  return postJson("/api/pos/import-backup", payload);
}

export function fetchPosQuarantinedBatches(
  branchId?: string | null,
): Promise<ApiResponse<{ data: PosQuarantinedBatchDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/quarantined-batches${qs}`, { method: "GET" });
}

export function reconcilePosQuarantinedBatch(
  batchId: string,
  payload: { decision: PosQuarantineDecision; notes?: string },
): Promise<ApiResponse<{ data: PosQuarantinedBatchDto; approval_item_id?: string | null }>> {
  return postJson(`/api/pos/quarantined-batches/${batchId}/reconcile`, payload);
}
