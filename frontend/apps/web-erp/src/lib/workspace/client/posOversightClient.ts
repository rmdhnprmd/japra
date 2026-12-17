import type {
  PosAnomalyAuditDto,
  PosAnomalyResolution,
  PosOpnameReviewDto,
  PosOrderDto,
  PosPaymentCardType,
  PosPaymentChannelDto,
  PosPaymentMethod,
  PosQuarantinedBatchDto,
  PosQuarantineDecision,
  PosRefundDto,
  PosReturnCondition,
  PosSelectableCoaDto,
  PosSettlementBatchDto,
  PosShiftDto,
  PosSyncBatchSummaryDto,
  PosSyncFailedItemDto,
  PosSyncResolutionAction,
  PosUnsettledChannelSummaryDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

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

export function fetchPosPaymentChannels(branchId?: string | null): Promise<
  ApiResponse<{
    data: PosPaymentChannelDto[];
    meta: { coas: PosSelectableCoaDto[] };
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/payment-channels${qs}`, { method: "GET" });
}

export function createPosPaymentChannel(payload: {
  branch_id?: string | null;
  code: string;
  name: string;
  payment_method: Exclude<PosPaymentMethod, "SPLIT">;
  card_type?: PosPaymentCardType | null;
  clearing_coa_id: string;
  settlement_coa_id?: string | null;
  mdr_expense_coa_id?: string | null;
  mdr_rate_pct?: number;
  requires_edc_details?: boolean;
  bank_name?: string | null;
  terminal_tid?: string | null;
  is_active?: boolean;
  sort_order?: number;
}): Promise<ApiResponse<{ data: PosPaymentChannelDto }>> {
  return postJson("/api/pos/payment-channels", payload);
}

export function updatePosPaymentChannel(
  channelId: string,
  payload: Partial<{
    name: string;
    payment_method: Exclude<PosPaymentMethod, "SPLIT">;
    card_type: PosPaymentCardType | null;
    clearing_coa_id: string;
    settlement_coa_id: string | null;
    mdr_expense_coa_id: string | null;
    mdr_rate_pct: number;
    requires_edc_details: boolean;
    bank_name: string | null;
    terminal_tid: string | null;
    is_active: boolean;
    sort_order: number;
  }>,
): Promise<ApiResponse<{ data: PosPaymentChannelDto }>> {
  return apiRequest(`/api/pos/payment-channels/${channelId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchPosSettlementBatches(branchId?: string | null): Promise<
  ApiResponse<{
    data: PosSettlementBatchDto[];
    meta: { unsettled_summary: PosUnsettledChannelSummaryDto[] };
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/settlement-batches${qs}`, { method: "GET" });
}

export function createPosSettlementBatch(payload: {
  branch_id?: string | null;
  pos_payment_channel_id: string;
  period_from: string;
  period_to: string;
  settlement_date?: string;
  settlement_coa_id?: string | null;
  settled_bank_amount: number;
  actual_mdr_amount?: number;
  bank_reference?: string | null;
  notes?: string | null;
}): Promise<ApiResponse<{ data: PosSettlementBatchDto }>> {
  return postJson("/api/pos/settlement-batches", payload);
}

export function postPosSettlementBatch(
  batchId: string,
): Promise<ApiResponse<{ data: PosSettlementBatchDto }>> {
  return postJson(`/api/pos/settlement-batches/${batchId}/post`, {});
}
