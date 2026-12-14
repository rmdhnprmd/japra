import type {
  DebitNoteDetailDto,
  DebitNoteDto,
  DebitNoteReturnType,
  PaginationMetaDto,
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

export interface DebitNoteLinePayload {
  product_id?: string | null;
  supplier_bill_line_id?: string | null;
  description: string;
  uom?: string | null;
  qty: number;
  unit_price: number;
  tax_rate?: number;
}

export interface CreateDebitNotePayload {
  branch_id?: string;
  supplier_id: string;
  supplier_bill_id?: string | null;
  goods_received_note_id?: string | null;
  return_type: DebitNoteReturnType;
  reason: string;
  notes?: string | null;
  lines: DebitNoteLinePayload[];
}

export interface UpdateDebitNotePayload {
  supplier_id: string;
  supplier_bill_id?: string | null;
  goods_received_note_id?: string | null;
  return_type: DebitNoteReturnType;
  reason: string;
  notes?: string | null;
  lines: DebitNoteLinePayload[];
}

export function fetchDebitNotes(
  params: {
    branch_id?: string | null;
    status?: string | null;
    return_type?: string | null;
    q?: string | null;
    page?: number | null;
    per_page?: number | null;
    sort?: string | null;
    dir?: "asc" | "desc" | null;
  } = {},
): Promise<
  ApiResponse<{
    data: DebitNoteDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: DebitNoteDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>(`/api/purchasing/debit-notes${qs}`, { method: "GET" });
}

export function downloadDebitNotesCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
    return_type?: string | null;
    q?: string | null;
    sort?: string | null;
    dir?: "asc" | "desc" | null;
  } = {},
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/purchasing/debit-notes/export${qs}`,
    "debit-notes.csv",
    "Failed to export Debit Notes CSV.",
  );
}

export function fetchDebitNoteDetail(
  dnId: string,
): Promise<ApiResponse<{ data: DebitNoteDetailDto }>> {
  return apiRequest<{ data: DebitNoteDetailDto }>(
    `/api/purchasing/debit-notes/${dnId}`,
    { method: "GET" },
  );
}

export function createDebitNote(
  payload: CreateDebitNotePayload,
): Promise<ApiResponse<{ data: DebitNoteDto }>> {
  return postJson<{ data: DebitNoteDto }>("/api/purchasing/debit-notes", payload);
}

export function updateDebitNote(
  dnId: string,
  payload: UpdateDebitNotePayload,
): Promise<ApiResponse<{ data: DebitNoteDto }>> {
  return patchJson<{ data: DebitNoteDto }>(
    `/api/purchasing/debit-notes/${dnId}`,
    payload,
  );
}

export function submitDebitNote(
  dnId: string,
): Promise<ApiResponse<{ data: DebitNoteDto; approval_item_id: string }>> {
  return postJson<{ data: DebitNoteDto; approval_item_id: string }>(
    `/api/purchasing/debit-notes/${dnId}/submit`,
  );
}

export function cancelDebitNote(
  dnId: string,
  reason?: string,
): Promise<ApiResponse<{ data: DebitNoteDto }>> {
  return postJson<{ data: DebitNoteDto }>(
    `/api/purchasing/debit-notes/${dnId}/cancel`,
    reason?.trim() ? { reason: reason.trim() } : {},
  );
}

export function dispatchDebitNoteReturn(
  dnId: string,
): Promise<ApiResponse<{ data: DebitNoteDto }>> {
  return postJson<{ data: DebitNoteDto }>(
    `/api/purchasing/debit-notes/${dnId}/dispatch-return`,
  );
}

export function postDebitNoteAdjustment(
  dnId: string,
): Promise<ApiResponse<{ data: DebitNoteDto }>> {
  return postJson<{ data: DebitNoteDto }>(
    `/api/purchasing/debit-notes/${dnId}/post-adjustment`,
  );
}

export function fetchDebitNotePdfBlob(
  dnId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/debit-notes/${dnId}/pdf`,
    "Failed to load Debit Note PDF.",
    signal,
  );
}

export async function downloadDebitNotePdf(
  dnId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/purchasing/debit-notes/${dnId}/pdf`,
    filename,
    "Failed to download Debit Note PDF.",
  );
}
