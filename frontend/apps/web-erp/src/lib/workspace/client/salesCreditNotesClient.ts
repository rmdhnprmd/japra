import type {
  CreditNoteDetailDto,
  CreditNoteDto,
  ReturnCondition,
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
import {
  fetchSalesDocumentList,
  type FetchSalesDocumentsParams,
  type SalesDocumentListPayload,
} from "./salesDocumentsQuery";

export function fetchCreditNotes(
  params?: string | null | FetchSalesDocumentsParams,
): Promise<ApiResponse<SalesDocumentListPayload<CreditNoteDto>>> {
  return fetchSalesDocumentList<CreditNoteDto>("/api/sales/credit-notes", params);
}

export function fetchCreditNoteDetail(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDetailDto }>> {
  return apiRequest<{ data: CreditNoteDetailDto }>(
    `/api/sales/credit-notes/${cnId}`,
    { method: "GET" },
  );
}

export function fetchCreditNotePdfBlob(
  cnId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/sales/credit-notes/${cnId}/pdf`,
    "Failed to load Credit Note PDF.",
    signal,
  );
}

export async function downloadCreditNotePdf(
  cnId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/sales/credit-notes/${cnId}/pdf`,
    filename,
    "Failed to download Credit Note PDF.",
  );
}

export function downloadCreditNotesCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "credit-notes.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    q: params.q?.trim() || undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/credit-notes/export${qs}`,
    filename,
    "Failed to export Credit Notes CSV.",
  );
}

export function createCreditNote(payload: {
  branch_id?: string;
  sales_invoice_id: string;
  reason: string;
  notes?: string;
  lines: Array<{
    product_id?: string;
    return_condition: ReturnCondition;
    qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return postJson<{ data: CreditNoteDto }>("/api/sales/credit-notes", payload);
}

export function updateCreditNote(
  cnId: string,
  payload: {
    reason: string;
    notes?: string | null;
    lines: Array<{
      product_id?: string;
      return_condition: ReturnCondition;
      qty: number;
      unit_price: number;
      tax_rate?: number;
    }>;
  },
): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return patchJson<{ data: CreditNoteDto }>(
    `/api/sales/credit-notes/${cnId}`,
    payload,
  );
}

export function submitCreditNote(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDto; approval_item_id: string }>> {
  return postJson<{ data: CreditNoteDto; approval_item_id: string }>(
    `/api/sales/credit-notes/${cnId}/submit`,
  );
}

export function cancelCreditNote(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return postJson<{ data: CreditNoteDto }>(
    `/api/sales/credit-notes/${cnId}/cancel`,
    {},
  );
}

export function postCreditNoteReversal(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return postJson<{ data: CreditNoteDto }>(
    `/api/sales/credit-notes/${cnId}/post`,
  );
}
