import type { SalesOrderDetailDto, SalesOrderDto } from "@japra/api-contract";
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
  return apiRequest<PaginatedListResponse<SalesOrderDto>>(`/api/sales/orders${qs}`, {
    method: "GET",
  });
}

export function fetchSalesOrderDetail(
  soId: string,
): Promise<ApiResponse<{ data: SalesOrderDetailDto }>> {
  return apiRequest<{ data: SalesOrderDetailDto }>(`/api/sales/orders/${soId}`, {
    method: "GET",
  });
}

export function createSalesOrder(payload: {
  branch_id?: string;
  customer_id: string;
  payment_terms_type?: "CASH" | "CREDIT";
  has_special_discount?: boolean;
  currency_code?: string;
  exchange_rate?: number;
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
  return patchJson<{ data: SalesOrderDto }>(`/api/sales/orders/${soId}`, payload);
}

export function submitSalesOrder(
  soId: string,
  payload?: { escalate_credit_override?: boolean },
): Promise<ApiResponse<{ data: SalesOrderDto; approval_item_id: string | null }>> {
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

export function downloadSalesOrdersCsv(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string;
    sort?: string | null;
    dir?: "asc" | "desc";
  } = {},
  filename = "sales-orders.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    branch_id: params.branch_id,
    status: params.status && params.status !== "ALL" ? params.status : undefined,
    q: params.q?.trim() || undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/sales/orders/export${qs}`,
    filename,
    "Failed to export Sales Orders CSV.",
  );
}
