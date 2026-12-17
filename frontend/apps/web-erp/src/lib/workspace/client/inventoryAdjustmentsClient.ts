import type {
  PaginationMetaDto,
  StockAdjustmentDto,
  StockAdjustmentReasonCode,
  StoreStockAdjustmentPayload,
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
} from "./helpers";

export function fetchStockAdjustments(params: {
  branch_id?: string | null;
  status?: string;
  reason_code?: StockAdjustmentReasonCode | "ALL";
  q?: string;
  page?: number;
  per_page?: number;
} = {}): Promise<ApiResponse<{ data: StockAdjustmentDto[]; meta?: PaginationMetaDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: StockAdjustmentDto[]; meta?: PaginationMetaDto }>(
    `/api/inventory/adjustments${qs}`,
    { method: "GET" },
  );
}

export function downloadStockAdjustmentsCsv(params: {
  branch_id?: string | null;
  status?: string;
  reason_code?: string;
  q?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/adjustments/export${qs}`,
    "stock-adjustments.csv",
    "Failed to export Stock Adjustments CSV.",
  );
}

export function fetchStockAdjustmentDetail(
  adjustmentId: string,
): Promise<ApiResponse<{ data: StockAdjustmentDto }>> {
  return apiRequest<{ data: StockAdjustmentDto }>(
    `/api/inventory/adjustments/${adjustmentId}`,
    { method: "GET" },
  );
}

export function fetchStockAdjustmentPdfBlob(
  adjustmentId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/inventory/adjustments/${adjustmentId}/pdf`,
    "Failed to load Stock Adjustment PDF.",
    signal,
  );
}

export function downloadStockAdjustmentPdf(
  adjustmentId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/inventory/adjustments/${adjustmentId}/pdf`,
    filename,
    "Failed to download Stock Adjustment PDF.",
  );
}

export function createStockAdjustment(
  payload: StoreStockAdjustmentPayload,
): Promise<ApiResponse<{ data: StockAdjustmentDto }>> {
  return postJson<{ data: StockAdjustmentDto }>(
    "/api/inventory/adjustments",
    payload,
  );
}

export function updateStockAdjustment(
  adjustmentId: string,
  payload: Partial<StoreStockAdjustmentPayload>,
): Promise<ApiResponse<{ data: StockAdjustmentDto }>> {
  return patchJson<{ data: StockAdjustmentDto }>(
    `/api/inventory/adjustments/${adjustmentId}`,
    payload,
  );
}

export function submitStockAdjustment(
  adjustmentId: string,
): Promise<ApiResponse<{ data: StockAdjustmentDto; approval_item_id: string }>> {
  return postJson<{ data: StockAdjustmentDto; approval_item_id: string }>(
    `/api/inventory/adjustments/${adjustmentId}/submit`,
    {},
  );
}

export function cancelStockAdjustment(
  adjustmentId: string,
): Promise<ApiResponse<{ data: StockAdjustmentDto }>> {
  return postJson<{ data: StockAdjustmentDto }>(
    `/api/inventory/adjustments/${adjustmentId}/cancel`,
    {},
  );
}
