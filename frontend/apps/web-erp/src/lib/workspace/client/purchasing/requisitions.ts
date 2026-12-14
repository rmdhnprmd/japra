import type {
  PaginationMetaDto,
  PurchaseOrderDto,
  PurchaseRequisitionDetailDto,
  PurchaseRequisitionDto,
  PurchaseRequisitionIndexSummaryDto,
  PurchaseRequisitionPriority,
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

export interface PurchaseRequisitionLinePayload {
  product_id: string;
  qty_requested: number;
  estimated_unit_price?: number | null;
  preferred_supplier_id?: string | null;
  notes?: string | null;
}

export interface UpsertPurchaseRequisitionPayload {
  branch_id?: string;
  priority?: PurchaseRequisitionPriority;
  needed_by_date?: string | null;
  department_or_cost_center?: string | null;
  justification?: string | null;
  notes?: string | null;
  lines: PurchaseRequisitionLinePayload[];
}

export interface ConvertRequisitionToPoLinePayload {
  pr_line_id?: string | null;
  product_id?: string | null;
  ordered_qty?: number | null;
  unit_price?: number | null;
  tax_rate?: number | null;
  notes?: string | null;
}

export interface ConvertRequisitionToPoPayload {
  supplier_id: string;
  expected_delivery_date?: string | null;
  notes?: string | null;
  lines?: ConvertRequisitionToPoLinePayload[];
}

export interface FetchPurchaseRequisitionsParams {
  branch_id?: string | null;
  status?: string | null;
  priority?: string | null;
  q?: string | null;
  page?: number | null;
  per_page?: number | null;
}

function buildListQs(params: FetchPurchaseRequisitionsParams): string {
  return buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    priority: params.priority && params.priority !== "ALL" ? params.priority : undefined,
    q: params.q?.trim() || undefined,
    page: params.page,
    per_page: params.per_page,
  });
}

export function fetchPurchaseRequisitions(params: FetchPurchaseRequisitionsParams = {}) {
  return apiRequest<{
    data: PurchaseRequisitionDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
    summary?: PurchaseRequisitionIndexSummaryDto;
  }>(`/api/purchasing/requisitions${buildListQs(params)}`, { method: "GET" });
}

export function downloadPurchaseRequisitionsCsv(
  params: Omit<FetchPurchaseRequisitionsParams, "page" | "per_page"> = {},
): Promise<{ ok: boolean; error?: string }> {
  return downloadCsvBlobFile(
    `/api/purchasing/requisitions/export${buildListQs(params)}`,
    "purchase-requisitions.csv",
    "Failed to export Purchase Requisitions CSV.",
  );
}

export function fetchPurchaseRequisitionDetail(
  prId: string,
): Promise<ApiResponse<{ data: PurchaseRequisitionDetailDto }>> {
  return apiRequest<{ data: PurchaseRequisitionDetailDto }>(
    `/api/purchasing/requisitions/${prId}`,
    { method: "GET" },
  );
}

export function createPurchaseRequisition(
  payload: UpsertPurchaseRequisitionPayload,
): Promise<ApiResponse<{ data: PurchaseRequisitionDto }>> {
  return postJson<{ data: PurchaseRequisitionDto }>("/api/purchasing/requisitions", payload);
}

export function updatePurchaseRequisition(
  prId: string,
  payload: Omit<UpsertPurchaseRequisitionPayload, "branch_id">,
): Promise<ApiResponse<{ data: PurchaseRequisitionDto }>> {
  return patchJson<{ data: PurchaseRequisitionDto }>(
    `/api/purchasing/requisitions/${prId}`,
    payload,
  );
}

export function submitPurchaseRequisition(
  prId: string,
): Promise<ApiResponse<{ data: PurchaseRequisitionDto; approval_item_id: string }>> {
  return postJson<{ data: PurchaseRequisitionDto; approval_item_id: string }>(
    `/api/purchasing/requisitions/${prId}/submit`,
  );
}

export function cancelPurchaseRequisition(
  prId: string,
): Promise<ApiResponse<{ data: PurchaseRequisitionDto }>> {
  return postJson<{ data: PurchaseRequisitionDto }>(
    `/api/purchasing/requisitions/${prId}/cancel`,
  );
}

export function convertPurchaseRequisitionToPo(
  prId: string,
  payload: ConvertRequisitionToPoPayload,
): Promise<ApiResponse<{ data: PurchaseRequisitionDto; purchase_order: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseRequisitionDto; purchase_order: PurchaseOrderDto }>(
    `/api/purchasing/requisitions/${prId}/convert-to-po`,
    payload,
  );
}

export function fetchPurchaseRequisitionPdfBlob(
  prId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/requisitions/${prId}/pdf`,
    "Failed to load Purchase Requisition PDF.",
    signal,
  );
}

export function downloadPurchaseRequisitionPdf(prId: string, filename: string) {
  return downloadPdfBlobFile(
    `/api/purchasing/requisitions/${prId}/pdf`,
    filename,
    "Failed to download Purchase Requisition PDF.",
  );
}
