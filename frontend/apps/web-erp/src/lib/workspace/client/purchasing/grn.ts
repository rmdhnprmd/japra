import type {
  GoodsReceivedNoteDto,
  GrnDetailDto,
  PaginationMetaDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export function fetchGrns(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string | null;
    page?: number | null;
    per_page?: number | null;
    sort?: string | null;
    dir?: "asc" | "desc" | null;
  } = {},
): Promise<
  ApiResponse<{
    data: GoodsReceivedNoteDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: GoodsReceivedNoteDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>(`/api/purchasing/grn${qs}`, { method: "GET" });
}

export function downloadGrnsCsv(params: {
  branch_id?: string | null;
  status?: string | null;
  q?: string | null;
  sort?: string | null;
  dir?: "asc" | "desc" | null;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/purchasing/grn/export${qs}`,
    "goods-received-notes.csv",
    "Failed to export GRNs CSV.",
  );
}

export function fetchGrnDetail(
  grnId: string,
): Promise<ApiResponse<{ data: GrnDetailDto }>> {
  return apiRequest<{ data: GrnDetailDto }>(`/api/purchasing/grn/${grnId}`, { method: "GET" });
}

export function recordGrn(payload: {
  branch_id?: string;
  purchase_order_id: string;
  vendor_delivery_no?: string;
  notes?: string;
  lines: Array<{
    purchase_order_line_id: string;
    received_qty: number;
    damaged_qty?: number;
    batch_number?: string | null;
    expiry_date?: string | null;
    bin_id?: string | null;
    notes?: string;
  }>;
}): Promise<ApiResponse<{ data: GoodsReceivedNoteDto; cogs_variance_total: number }>> {
  return postJson<{ data: GoodsReceivedNoteDto; cogs_variance_total: number }>(
    "/api/purchasing/grn",
    payload,
  );
}

export function reverseGrn(
  grnId: string,
  payload: { reason: string },
): Promise<ApiResponse<{ data: GoodsReceivedNoteDto; reversal_journal_number: string | null }>> {
  return postJson<{ data: GoodsReceivedNoteDto; reversal_journal_number: string | null }>(
    `/api/purchasing/grn/${grnId}/reverse`,
    payload,
  );
}

export function fetchGrnPdfBlob(
  grnId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/grn/${grnId}/pdf`,
    "Failed to load Goods Received Note PDF.",
    signal,
  );
}

export async function downloadGrnPdf(
  grnId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/purchasing/grn/${grnId}/pdf`,
    filename,
    "Failed to download Goods Received Note PDF.",
  );
}

