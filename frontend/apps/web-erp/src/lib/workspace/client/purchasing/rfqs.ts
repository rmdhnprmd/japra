import type {
  PaginationMetaDto,
  PurchaseOrderDto,
  PurchaseRfqDetailDto,
  PurchaseRfqDto,
  PurchaseRfqIndexSummaryDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export interface PurchaseRfqLinePayload {
  product_id: string;
  qty_requested: number;
  target_unit_price?: number | null;
  notes?: string | null;
}

export interface UpsertPurchaseRfqPayload {
  branch_id?: string;
  purchase_requisition_id?: string | null;
  title: string;
  submission_deadline?: string | null;
  notes?: string | null;
  supplier_ids: string[];
  lines?: PurchaseRfqLinePayload[];
}

export interface RecordRfqVendorQuotePayload {
  supplier_id: string;
  quote_status?: "QUOTED" | "DECLINED";
  quote_reference?: string | null;
  lead_time_days?: number | null;
  payment_terms_notes?: string | null;
  valid_until?: string | null;
  notes?: string | null;
  line_quotes?: Array<{
    rfq_line_id: string;
    quoted_unit_price: number;
    notes?: string | null;
  }>;
}

export interface AwardPurchaseRfqPayload {
  supplier_id: string;
  award_reason?: string | null;
  expected_delivery_date?: string | null;
  notes?: string | null;
}

export interface FetchPurchaseRfqsParams {
  branch_id?: string | null;
  status?: string | null;
  purchase_requisition_id?: string | null;
  q?: string | null;
  page?: number | null;
  per_page?: number | null;
}

function buildListQs(params: FetchPurchaseRfqsParams): string {
  return buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    purchase_requisition_id: params.purchase_requisition_id || undefined,
    q: params.q?.trim() || undefined,
    page: params.page,
    per_page: params.per_page,
  });
}

export function fetchPurchaseRfqs(params: FetchPurchaseRfqsParams = {}) {
  return apiRequest<{
    data: PurchaseRfqDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
    summary?: PurchaseRfqIndexSummaryDto;
  }>(`/api/purchasing/rfqs${buildListQs(params)}`, { method: "GET" });
}

export function downloadPurchaseRfqsCsv(
  params: Omit<FetchPurchaseRfqsParams, "page" | "per_page"> = {},
): Promise<{ ok: boolean; error?: string }> {
  return downloadCsvBlobFile(
    `/api/purchasing/rfqs/export${buildListQs(params)}`,
    "purchase-rfqs.csv",
    "Failed to export Purchase RFQs CSV.",
  );
}

export function fetchPurchaseRfqDetail(
  rfqId: string,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return apiRequest<{ data: PurchaseRfqDetailDto }>(`/api/purchasing/rfqs/${rfqId}`, {
    method: "GET",
  });
}

export function createPurchaseRfq(
  payload: UpsertPurchaseRfqPayload,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return postJson<{ data: PurchaseRfqDetailDto }>("/api/purchasing/rfqs", payload);
}

export function updatePurchaseRfq(
  rfqId: string,
  payload: Omit<UpsertPurchaseRfqPayload, "branch_id" | "purchase_requisition_id">,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return patchJson<{ data: PurchaseRfqDetailDto }>(`/api/purchasing/rfqs/${rfqId}`, payload);
}

export function openPurchaseRfq(
  rfqId: string,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return postJson<{ data: PurchaseRfqDetailDto }>(`/api/purchasing/rfqs/${rfqId}/open`);
}

export function cancelPurchaseRfq(
  rfqId: string,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return postJson<{ data: PurchaseRfqDetailDto }>(`/api/purchasing/rfqs/${rfqId}/cancel`);
}

export function recordRfqVendorQuote(
  rfqId: string,
  payload: RecordRfqVendorQuotePayload,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto }>> {
  return postJson<{ data: PurchaseRfqDetailDto }>(
    `/api/purchasing/rfqs/${rfqId}/quotes`,
    payload,
  );
}

export function awardPurchaseRfq(
  rfqId: string,
  payload: AwardPurchaseRfqPayload,
): Promise<ApiResponse<{ data: PurchaseRfqDetailDto; purchase_order: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseRfqDetailDto; purchase_order: PurchaseOrderDto }>(
    `/api/purchasing/rfqs/${rfqId}/award`,
    payload,
  );
}

export function fetchPurchaseRfqPdfBlob(
  rfqId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/rfqs/${rfqId}/pdf`,
    "Failed to load Purchase RFQ PDF.",
    signal,
  );
}

export function downloadPurchaseRfqPdf(rfqId: string, filename: string) {
  return downloadPdfBlobFile(
    `/api/purchasing/rfqs/${rfqId}/pdf`,
    filename,
    "Failed to download Purchase RFQ PDF.",
  );
}
