import type {
  CreditNoteDetailDto,
  CreditNoteDto,
  ReturnCondition,
  SalesInvoiceDetailDto,
  SalesInvoiceDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postJson,
  type PdfBlobResult,
} from "./helpers";

export function fetchSalesInvoices(
  branchId?: string | null,
): Promise<ApiResponse<{ data: SalesInvoiceDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: SalesInvoiceDto[] }>(`/api/sales/invoices${qs}`, {
    method: "GET",
  });
}

export function fetchSalesInvoiceDetail(
  invoiceId: string,
): Promise<ApiResponse<{ data: SalesInvoiceDetailDto }>> {
  return apiRequest<{ data: SalesInvoiceDetailDto }>(
    `/api/sales/invoices/${invoiceId}`,
    { method: "GET" },
  );
}

export function createSalesInvoice(payload: {
  branch_id?: string;
  sales_order_id?: string;
  delivery_order_id?: string;
  customer_id?: string;
  due_date: string;
  tax_invoice_no?: string;
  notes?: string;
  lines?: Array<{
    product_id?: string;
    description: string;
    qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: SalesInvoiceDto }>> {
  return postJson<{ data: SalesInvoiceDto }>("/api/sales/invoices", payload);
}

export function verifyInvoiceAr(
  invoiceId: string,
  payload: {
    amount?: number;
    cash_bank_account_id: string;
    payment_date?: string;
    transfer_reference: string;
    notes?: string;
  },
): Promise<ApiResponse<{ data: SalesInvoiceDto; owner_approved: boolean }>> {
  return postJson<{ data: SalesInvoiceDto; owner_approved: boolean }>(
    `/api/sales/invoices/${invoiceId}/verify-ar`,
    payload,
  );
}

export function requestArVerification(
  invoiceId: string,
  payload: {
    amount?: number;
    cash_bank_account_id?: string;
    payment_date?: string;
    transfer_reference?: string;
    notes?: string;
  },
): Promise<ApiResponse<{ approval_item: Record<string, unknown> }>> {
  return postJson(
    `/api/sales/invoices/${invoiceId}/request-ar-verification`,
    payload,
  );
}

export function fetchSalesInvoicePdfBlob(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/sales/invoices/${invoiceId}/pdf`,
    "Failed to load Sales Invoice PDF.",
    signal,
  );
}

export async function downloadSalesInvoicePdf(
  invoiceId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/sales/invoices/${invoiceId}/pdf`,
    filename,
    "Failed to download Sales Invoice PDF.",
  );
}

export function fetchCreditNotes(
  branchId?: string | null,
): Promise<ApiResponse<{ data: CreditNoteDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: CreditNoteDto[] }>(`/api/sales/credit-notes${qs}`, {
    method: "GET",
  });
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

export function submitCreditNote(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDto; approval_item_id: string }>> {
  return postJson<{ data: CreditNoteDto; approval_item_id: string }>(
    `/api/sales/credit-notes/${cnId}/submit`,
  );
}

export function postCreditNoteReversal(
  cnId: string,
): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return postJson<{ data: CreditNoteDto }>(
    `/api/sales/credit-notes/${cnId}/post`,
  );
}
