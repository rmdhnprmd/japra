import type {
  SalesOrderDto,
  SalesQuotationDetailDto,
  SalesQuotationDto,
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
import type { PaginatedListResponse } from "./salesCustomersClient";

export interface FetchSalesQuotationsParams {
  branch_id?: string | null;
  status?: string | null;
  q?: string;
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export function fetchSalesQuotations(
  params?: string | null | FetchSalesQuotationsParams,
): Promise<ApiResponse<PaginatedListResponse<SalesQuotationDto>>> {
  const resolved: FetchSalesQuotationsParams =
    typeof params === "string" || params === null || params === undefined
      ? { branch_id: params }
      : params;
  const qs = buildQueryString({
    branch_id: resolved.branch_id,
    status: resolved.status && resolved.status !== "ALL" ? resolved.status : undefined,
    q: resolved.q?.trim() || undefined,
    page: resolved.page,
    per_page: resolved.per_page,
    sort: resolved.sort || undefined,
    dir: resolved.sort ? resolved.dir : undefined,
  });
  return apiRequest<PaginatedListResponse<SalesQuotationDto>>(
    `/api/sales/quotations${qs}`,
    { method: "GET" },
  );
}

export function fetchSalesQuotationDetail(
  quotationId: string,
): Promise<ApiResponse<{ data: SalesQuotationDetailDto }>> {
  return apiRequest<{ data: SalesQuotationDetailDto }>(
    `/api/sales/quotations/${quotationId}`,
    { method: "GET" },
  );
}

export function createSalesQuotation(payload: {
  branch_id?: string;
  customer_id: string;
  valid_until: string;
  currency_code?: string;
  exchange_rate?: number;
  notes?: string;
  lines: Array<{
    product_id: string;
    uom_name?: string;
    qty: number;
    unit_price: number;
    discount_amount?: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: SalesQuotationDto }>> {
  return postJson<{ data: SalesQuotationDto }>("/api/sales/quotations", payload);
}

export function updateSalesQuotation(
  quotationId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<{ data: SalesQuotationDto }>> {
  return patchJson<{ data: SalesQuotationDto }>(
    `/api/sales/quotations/${quotationId}`,
    payload,
  );
}

export function convertQuotationToSalesOrder(
  quotationId: string,
  payload?: { payment_terms_type?: "CASH" | "CREDIT" },
): Promise<ApiResponse<{ quotation: SalesQuotationDto; sales_order: SalesOrderDto }>> {
  return postJson<{ quotation: SalesQuotationDto; sales_order: SalesOrderDto }>(
    `/api/sales/quotations/${quotationId}/convert`,
    payload ?? {},
  );
}

export function cancelSalesQuotation(
  quotationId: string,
): Promise<ApiResponse<{ data: SalesQuotationDto }>> {
  return postJson<{ data: SalesQuotationDto }>(
    `/api/sales/quotations/${quotationId}/cancel`,
    {},
  );
}

export interface SendSalesQuotationEmailPayload {
  recipient_email?: string;
  custom_message?: string;
}

export function sendSalesQuotationEmail(
  quotationId: string,
  payload: SendSalesQuotationEmailPayload,
): Promise<ApiResponse<{ data: SalesQuotationDto; recipient_email: string }>> {
  return postJson<{ data: SalesQuotationDto; recipient_email: string }>(
    `/api/sales/quotations/${quotationId}/send-email`,
    payload,
  );
}

export interface CreateSalesQuotationWhatsappLinkPayload {
  recipient_phone?: string;
  custom_message?: string;
  expires_in_days?: number;
}

export interface SalesQuotationWhatsappLinkResult {
  data: SalesQuotationDto;
  signed_pdf_url: string;
  expires_at: string;
  whatsapp_url: string | null;
  message_text: string;
  recipient_phone: string | null;
  filename: string;
}

export function createSalesQuotationWhatsappLink(
  quotationId: string,
  payload: CreateSalesQuotationWhatsappLinkPayload,
): Promise<ApiResponse<SalesQuotationWhatsappLinkResult>> {
  return postJson<SalesQuotationWhatsappLinkResult>(
    `/api/sales/quotations/${quotationId}/whatsapp-link`,
    payload,
  );
}

export function fetchSalesQuotationPdfBlob(
  quotationId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/sales/quotations/${quotationId}/pdf`,
    "Failed to load Sales Quotation PDF.",
    signal,
  );
}

export async function downloadSalesQuotationPdf(
  quotationId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/sales/quotations/${quotationId}/pdf`,
    filename,
    "Failed to download Sales Quotation PDF.",
  );
}

export function downloadSalesQuotationsCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "sales-quotations.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    q: params.q?.trim() || undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/quotations/export${qs}`,
    filename,
    "Failed to export Sales Quotations CSV.",
  );
}
