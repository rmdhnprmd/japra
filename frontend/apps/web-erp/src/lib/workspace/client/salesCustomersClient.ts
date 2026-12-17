import type {
  CustomerDetailDto,
  CustomerDto,
  CustomerRefundDto,
  PaginationMetaDto,
  SalesInvoiceDetailDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadAttachmentBlobFile,
  downloadCsvBlobFile,
  patchJson,
  postFormData,
  postJson,
} from "./helpers";

export interface PaginatedListResponse<T> {
  data: T[];
  pagination?: PaginationMetaDto;
  status_counts?: Record<string, number>;
}

export interface FetchCustomersParams {
  q?: string;
  status?: "active" | "deleted";
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export function fetchCustomers(
  params?: string | FetchCustomersParams,
): Promise<ApiResponse<PaginatedListResponse<CustomerDto> & { deleted_count?: number }>> {
  const resolved: FetchCustomersParams =
    typeof params === "string" ? { q: params } : (params ?? {});
  const qs = buildQueryString({
    q: resolved.q?.trim() || undefined,
    status: resolved.status && resolved.status !== "active" ? resolved.status : undefined,
    page: resolved.page,
    per_page: resolved.per_page,
    sort: resolved.sort || undefined,
    dir: resolved.sort ? resolved.dir : undefined,
  });
  return apiRequest<PaginatedListResponse<CustomerDto> & { deleted_count?: number }>(
    `/api/sales/customers${qs}`,
    { method: "GET" },
  );
}

export function downloadCustomersCsv(
  params: {
    q?: string;
    status?: "active" | "deleted";
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "customers.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    q: params.q?.trim() || undefined,
    status: params.status && params.status !== "active" ? params.status : undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/customers/export${qs}`,
    filename,
    "Failed to export Customers CSV.",
  );
}

export function fetchCustomerLocationNames(): Promise<ApiResponse<{ data: string[] }>> {
  return apiRequest<{ data: string[] }>("/api/sales/customers/location-names", {
    method: "GET",
  });
}

export function fetchCustomerDetail(
  customerId: string,
): Promise<ApiResponse<{ data: CustomerDetailDto }>> {
  return apiRequest<{ data: CustomerDetailDto }>(`/api/sales/customers/${customerId}`, {
    method: "GET",
  });
}

export function createCustomer(payload: {
  branch_id?: string;
  code: string;
  name: string;
  customer_group_id?: string | null;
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

export function restoreCustomer(
  customerId: string,
  branchId?: string,
): Promise<ApiResponse<{ status: string; data: CustomerDto }>> {
  return postJson<{ status: string; data: CustomerDto }>(
    `/api/sales/customers/${customerId}/restore`,
    branchId ? { branch_id: branchId } : {},
  );
}

export function applyCustomerCreditToInvoice(
  invoiceId: string,
  payload: {
    branch_id?: string;
    amount: number;
    application_date?: string;
    notes?: string;
  },
): Promise<
  ApiResponse<{
    data: SalesInvoiceDetailDto;
    application_number: string;
    applied_amount: number;
  }>
> {
  return postJson<{
    data: SalesInvoiceDetailDto;
    application_number: string;
    applied_amount: number;
  }>(`/api/sales/invoices/${invoiceId}/apply-credit`, payload);
}

export function requestCustomerRefund(
  customerId: string,
  payload: {
    branch_id?: string;
    cash_bank_account_id: string;
    amount: number;
    refund_date?: string;
    transfer_reference?: string;
    reason: string;
    notes?: string;
    payment_proof?: File | null;
  },
): Promise<
  ApiResponse<{
    data: CustomerRefundDto;
    approval_item_id: string;
    status: string;
  }>
> {
  if (payload.payment_proof) {
    const form = new FormData();
    if (payload.branch_id) form.append("branch_id", payload.branch_id);
    form.append("cash_bank_account_id", payload.cash_bank_account_id);
    form.append("amount", String(payload.amount));
    if (payload.refund_date) form.append("refund_date", payload.refund_date);
    if (payload.transfer_reference) form.append("transfer_reference", payload.transfer_reference);
    form.append("reason", payload.reason);
    if (payload.notes) form.append("notes", payload.notes);
    form.append("payment_proof", payload.payment_proof);

    return postFormData<{
      data: CustomerRefundDto;
      approval_item_id: string;
      status: string;
    }>(`/api/sales/customers/${customerId}/refunds`, form);
  }

  return postJson<{
    data: CustomerRefundDto;
    approval_item_id: string;
    status: string;
  }>(`/api/sales/customers/${customerId}/refunds`, payload);
}

export function downloadCustomerRefundPaymentProof(
  customerId: string,
  refundId: string,
  refundNumber: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadAttachmentBlobFile(
    `/api/sales/customers/${customerId}/refunds/${refundId}/payment-proof`,
    `${refundNumber}-proof`,
    "Failed to download customer refund payment proof.",
  );
}

export function cancelCustomerRefund(
  customerId: string,
  refundId: string,
  branchId?: string,
): Promise<ApiResponse<{ status: string; refund_id: string }>> {
  return postJson<{ status: string; refund_id: string }>(
    `/api/sales/customers/${customerId}/refunds/${refundId}/cancel`,
    branchId ? { branch_id: branchId } : {},
  );
}
