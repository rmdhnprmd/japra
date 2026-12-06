import type {
  CustomerDetailDto,
  CustomerDto,
  PaginationMetaDto,
  SalesOrderDetailDto,
  SalesOrderDto,
  SalesQuotationDetailDto,
  SalesQuotationDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "./helpers";

export interface PaginatedListResponse<T> {
  data: T[];
  pagination?: PaginationMetaDto;
  status_counts?: Record<string, number>;
}

export interface FetchCustomersParams {
  q?: string;
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export function fetchCustomers(
  params?: string | FetchCustomersParams,
): Promise<ApiResponse<PaginatedListResponse<CustomerDto>>> {
  const resolved: FetchCustomersParams =
    typeof params === "string" ? { q: params } : (params ?? {});
  const qs = buildQueryString({
    q: resolved.q?.trim() || undefined,
    page: resolved.page,
    per_page: resolved.per_page,
    sort: resolved.sort || undefined,
    dir: resolved.sort ? resolved.dir : undefined,
  });
  return apiRequest<PaginatedListResponse<CustomerDto>>(
    `/api/sales/customers${qs}`,
    {
      method: "GET",
    },
  );
}

export function fetchCustomerLocationNames(): Promise<
  ApiResponse<{ data: string[] }>
> {
  return apiRequest<{ data: string[] }>(
    "/api/sales/customers/location-names",
    { method: "GET" },
  );
}

export function fetchCustomerDetail(
  customerId: string,
): Promise<ApiResponse<{ data: CustomerDetailDto }>> {
  return apiRequest<{ data: CustomerDetailDto }>(
    `/api/sales/customers/${customerId}`,
    { method: "GET" },
  );
}

export function createCustomer(payload: {
  branch_id?: string;
  code: string;
  name: string;
  pic_name?: string | null;
  location_name?: string | null;
  avatar_data_url?: string | null;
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

export function deleteCustomer(
  customerId: string,
  branchId?: string,
): Promise<ApiResponse<{ status: string; customer_id: string }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return deleteJson<{ status: string; customer_id: string }>(
    `/api/sales/customers/${customerId}${qs}`,
  );
}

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

export function fetchSalesOrders(
  params: {
    branch_id?: string | null;
    status?: string | null;
    deliverable_only?: boolean;
    q?: string;
    page?: number;
    per_page?: number;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
): Promise<ApiResponse<PaginatedListResponse<SalesOrderDto>>> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    deliverable_only: params.deliverable_only ? "1" : undefined,
    q: params.q?.trim() || undefined,
    page: params.page,
    per_page: params.per_page,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return apiRequest<PaginatedListResponse<SalesOrderDto>>(
    `/api/sales/orders${qs}`,
    {
      method: "GET",
    },
  );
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

export function cancelSalesOrder(
  soId: string,
): Promise<ApiResponse<{ data: SalesOrderDto }>> {
  return postJson<{ data: SalesOrderDto }>(`/api/sales/orders/${soId}/cancel`, {});
}

export function fetchSalesOrderPdfBlob(
  soId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/sales/orders/${soId}/pdf`,
    "Failed to load Sales Order PDF.",
    signal,
  );
}

export async function downloadSalesOrderPdf(
  soId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/sales/orders/${soId}/pdf`,
    filename,
    "Failed to download Sales Order PDF.",
  );
}

export * from "./salesInvoicesClient";
