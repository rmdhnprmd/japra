import type {
  CustomerDto,
  SalesOrderDetailDto,
  SalesOrderDto,
  SalesQuotationDetailDto,
  SalesQuotationDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "./helpers";

export function fetchCustomers(
  q?: string,
): Promise<ApiResponse<{ data: CustomerDto[] }>> {
  const qs = buildQueryString({ q: q?.trim() || undefined });
  return apiRequest<{ data: CustomerDto[] }>(`/api/sales/customers${qs}`, {
    method: "GET",
  });
}

export function createCustomer(payload: {
  branch_id?: string;
  code: string;
  name: string;
  contact_email?: string | null;
  phone_number?: string | null;
  tax_id_npwp?: string | null;
  payment_terms_days?: number;
  credit_limit?: number;
  address?: string | null;
}): Promise<ApiResponse<{ data: CustomerDto }>> {
  return postJson<{ data: CustomerDto }>("/api/sales/customers", payload);
}

export function updateCustomer(
  customerId: string,
  payload: Record<string, unknown>,
): Promise<
  ApiResponse<{
    data: CustomerDto;
    credit_limit_approval_submitted?: boolean;
    approval_item_id?: string | null;
  }>
> {
  return patchJson(`/api/sales/customers/${customerId}`, payload);
}

export function fetchSalesQuotations(
  branchId?: string | null,
): Promise<ApiResponse<{ data: SalesQuotationDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: SalesQuotationDto[] }>(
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
  return postJson<{ data: SalesQuotationDto }>(
    "/api/sales/quotations",
    payload,
  );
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
): Promise<
  ApiResponse<{ quotation: SalesQuotationDto; sales_order: SalesOrderDto }>
> {
  return postJson<{ quotation: SalesQuotationDto; sales_order: SalesOrderDto }>(
    `/api/sales/quotations/${quotationId}/convert`,
    payload ?? {},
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

export function fetchSalesOrders(
  params: {
    branch_id?: string | null;
    status?: string | null;
    deliverable_only?: boolean;
  } = {},
): Promise<ApiResponse<{ data: SalesOrderDto[] }>> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status,
    deliverable_only: params.deliverable_only ? "1" : undefined,
  });
  return apiRequest<{ data: SalesOrderDto[] }>(`/api/sales/orders${qs}`, {
    method: "GET",
  });
}

export function fetchSalesOrderDetail(
  soId: string,
): Promise<ApiResponse<{ data: SalesOrderDetailDto }>> {
  return apiRequest<{ data: SalesOrderDetailDto }>(
    `/api/sales/orders/${soId}`,
    { method: "GET" },
  );
}

export function createSalesOrder(payload: {
  branch_id?: string;
  customer_id: string;
  payment_terms_type?: "CASH" | "CREDIT";
  has_special_discount?: boolean;
  notes?: string;
  lines: Array<{
    product_id: string;
    uom_name?: string;
    ordered_qty: number;
    unit_price: number;
    discount_amount?: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: SalesOrderDto }>> {
  return postJson<{ data: SalesOrderDto }>("/api/sales/orders", payload);
}

export function updateSalesOrder(
  soId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<{ data: SalesOrderDto }>> {
  return patchJson<{ data: SalesOrderDto }>(
    `/api/sales/orders/${soId}`,
    payload,
  );
}

export function submitSalesOrder(
  soId: string,
  payload?: { escalate_credit_override?: boolean },
): Promise<
  ApiResponse<{ data: SalesOrderDto; approval_item_id: string | null }>
> {
  return postJson<{ data: SalesOrderDto; approval_item_id: string | null }>(
    `/api/sales/orders/${soId}/submit`,
    payload ?? {},
  );
}

export * from "./salesInvoicesClient";
