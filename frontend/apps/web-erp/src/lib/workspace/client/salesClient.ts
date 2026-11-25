import type {
  CreditNoteDto,
  CustomerDto,
  ReturnCondition,
  SalesInvoiceDto,
  SalesOrderDto,
  SalesQuotationDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "./helpers";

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

export function fetchSalesInvoices(
  branchId?: string | null,
): Promise<ApiResponse<{ data: SalesInvoiceDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: SalesInvoiceDto[] }>(`/api/sales/invoices${qs}`, {
    method: "GET",
  });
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

export function fetchCreditNotes(
  branchId?: string | null,
): Promise<ApiResponse<{ data: CreditNoteDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: CreditNoteDto[] }>(`/api/sales/credit-notes${qs}`, {
    method: "GET",
  });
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
