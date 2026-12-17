import type {
  SalesInvoiceArEscalationResponseDto,
  SalesInvoiceArReferenceContextDto,
  SalesInvoiceDetailDto,
  SalesInvoiceDto,
  SalesInvoiceMode,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  postFormData,
  postJson,
  type PdfBlobResult,
} from "./helpers";
import {
  fetchSalesDocumentList,
  type FetchSalesDocumentsParams,
  type SalesDocumentListPayload,
} from "./salesDocumentsQuery";

export type { FetchSalesDocumentsParams } from "./salesDocumentsQuery";
export * from "./salesCreditNotesClient";

export interface SalesInvoicesSummaryDto {
  total_count: number;
  open_count: number;
  open_balance: number;
  current_balance: number;
  overdue_count: number;
  overdue_balance: number;
  paid_count: number;
  partially_paid_count: number;
  collected_amount: number;
  draft_count: number;
  draft_amount: number;
}

export function fetchSalesInvoices(
  params?: string | null | FetchSalesDocumentsParams,
): Promise<ApiResponse<SalesDocumentListPayload<SalesInvoiceDto, SalesInvoicesSummaryDto>>> {
  return fetchSalesDocumentList<SalesInvoiceDto, SalesInvoicesSummaryDto>(
    "/api/sales/invoices",
    params,
  );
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
  delivery_order_ids?: string[];
  invoice_mode?: SalesInvoiceMode;
  progress_percent?: number;
  progress_label?: string;
  do_lines?: Array<{ delivery_order_line_id: string; qty: number }>;
  customer_id?: string;
  due_date: string;
  tax_invoice_no?: string;
  auto_allocate_nsfp?: boolean;
  nsfp_allocation_id?: string;
  tax_transaction_code?: string;
  currency_code?: string;
  exchange_rate?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  notes?: string;
  save_as_draft?: boolean;
  auto_resolve_price?: boolean;
  lines?: Array<{
    product_id?: string;
    description: string;
    qty: number;
    unit_price?: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: SalesInvoiceDto }>> {
  return postJson<{ data: SalesInvoiceDto }>("/api/sales/invoices", payload);
}

export function issueSalesInvoice(
  invoiceId: string,
): Promise<ApiResponse<{ data: SalesInvoiceDto }>> {
  return postJson<{ data: SalesInvoiceDto }>(
    `/api/sales/invoices/${invoiceId}/issue`,
    {},
  );
}

export function cancelSalesInvoice(
  invoiceId: string,
): Promise<ApiResponse<{ data: SalesInvoiceDto }>> {
  return postJson<{ data: SalesInvoiceDto }>(
    `/api/sales/invoices/${invoiceId}/cancel`,
    {},
  );
}

export function fetchSalesInvoiceArReferenceContext(
  invoiceId: string,
  params?: {
    reference?: string;
    include_recent?: boolean;
  },
): Promise<ApiResponse<{ data: SalesInvoiceArReferenceContextDto }>> {
  const qs = buildQueryString({
    reference: params?.reference?.trim() || undefined,
    include_recent:
      params?.include_recent !== undefined
        ? params.include_recent
          ? "1"
          : "0"
        : undefined,
  });
  return apiRequest<{ data: SalesInvoiceArReferenceContextDto }>(
    `/api/sales/invoices/${invoiceId}/ar-reference-context${qs}`,
    { method: "GET" },
  );
}

interface ArVerificationRequestPayload {
  amount?: number;
  cash_bank_account_id?: string;
  payment_date?: string;
  transfer_reference?: string;
  notes?: string;
  allow_overpayment?: boolean;
  payment_proof?: File | null;
}

function buildArVerificationFormData(payload: ArVerificationRequestPayload): FormData {
  const form = new FormData();
  if (payload.amount !== undefined) form.append("amount", String(payload.amount));
  if (payload.cash_bank_account_id) form.append("cash_bank_account_id", payload.cash_bank_account_id);
  if (payload.payment_date) form.append("payment_date", payload.payment_date);
  if (payload.transfer_reference) form.append("transfer_reference", payload.transfer_reference);
  if (payload.notes) form.append("notes", payload.notes);
  if (payload.allow_overpayment !== undefined) {
    form.append("allow_overpayment", payload.allow_overpayment ? "1" : "0");
  }
  if (payload.payment_proof) form.append("payment_proof", payload.payment_proof);
  return form;
}

export function verifyInvoiceAr(
  invoiceId: string,
  payload: {
    amount?: number;
    cash_bank_account_id: string;
    payment_date?: string;
    transfer_reference: string;
    notes?: string;
    allow_overpayment?: boolean;
    payment_proof?: File | null;
  },
): Promise<ApiResponse<{ data: SalesInvoiceDto; owner_approved: boolean }>> {
  if (payload.payment_proof) {
    return postFormData<{ data: SalesInvoiceDto; owner_approved: boolean }>(
      `/api/sales/invoices/${invoiceId}/verify-ar`,
      buildArVerificationFormData(payload),
    );
  }
  return postJson<{ data: SalesInvoiceDto; owner_approved: boolean }>(
    `/api/sales/invoices/${invoiceId}/verify-ar`,
    payload,
  );
}

export function requestArVerification(
  invoiceId: string,
  payload: ArVerificationRequestPayload,
): Promise<ApiResponse<SalesInvoiceArEscalationResponseDto>> {
  if (payload.payment_proof) {
    return postFormData<SalesInvoiceArEscalationResponseDto>(
      `/api/sales/invoices/${invoiceId}/request-ar-verification`,
      buildArVerificationFormData(payload),
    );
  }
  return postJson<SalesInvoiceArEscalationResponseDto>(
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

export function downloadSalesInvoicesCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "sales-invoices.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    q: params.q?.trim() || undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/invoices/export${qs}`,
    filename,
    "Failed to export Sales Invoices CSV.",
  );
}
