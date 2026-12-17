import type {
  PaginationMetaDto,
  PurchaseOrderDetailDto,
  PurchaseOrderDto,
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

export interface PurchaseOrdersSummaryDto {
  total_count: number;
  open_count: number;
  open_commitment: number;
  pending_approval_count: number;
  pending_approval_amount: number;
  awaiting_receipt_count: number;
  awaiting_receipt_amount: number;
  partially_received_count: number;
  draft_count: number;
  draft_amount: number;
}

export function fetchPurchaseOrders(params: {
  branch_id?: string | null;
  status?: string | null;
  receivable_only?: string | null;
  q?: string | null;
  page?: number | null;
  per_page?: number | null;
  sort?: string | null;
  dir?: "asc" | "desc" | null;
} = {}): Promise<
  ApiResponse<{
    data: PurchaseOrderDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
    summary?: PurchaseOrdersSummaryDto;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: PurchaseOrderDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
    summary?: PurchaseOrdersSummaryDto;
  }>(`/api/purchasing/orders${qs}`, { method: "GET" });
}

export function fetchPurchaseOrderDetail(
  poId: string,
): Promise<ApiResponse<{ data: PurchaseOrderDetailDto }>> {
  return apiRequest<{ data: PurchaseOrderDetailDto }>(`/api/purchasing/orders/${poId}`, {
    method: "GET",
  });
}

export function createPurchaseOrder(payload: {
  branch_id?: string;
  supplier_id: string;
  project_id?: string | null;
  expected_delivery_date?: string | null;
  currency_code?: string;
  exchange_rate?: number;
  notes?: string;
  lines: Array<{
    product_id: string;
    project_id?: string | null;
    line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX";
    is_asset_capex?: boolean;
    capex_asset_coa_code?: string | null;
    uom_name?: string;
    conversion_to_base?: number;
    ordered_qty: number;
    unit_price: number;
    tax_rate?: number;
    notes?: string;
  }>;
}): Promise<ApiResponse<{ data: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseOrderDto }>("/api/purchasing/orders", payload);
}

export interface UpdatePurchaseOrderPayload {
  supplier_id?: string;
  project_id?: string | null;
  expected_delivery_date?: string | null;
  currency_code?: string;
  exchange_rate?: number;
  notes?: string | null;
  lines?: Array<{
    product_id: string;
    project_id?: string | null;
    line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX";
    is_asset_capex?: boolean;
    capex_asset_coa_code?: string | null;
    uom_name?: string;
    conversion_to_base?: number;
    ordered_qty: number;
    unit_price: number;
    tax_rate?: number;
    notes?: string | null;
  }>;
}

export function updatePurchaseOrder(
  poId: string,
  payload: UpdatePurchaseOrderPayload,
): Promise<ApiResponse<{ data: PurchaseOrderDto }>> {
  return patchJson<{ data: PurchaseOrderDto }>(`/api/purchasing/orders/${poId}`, payload);
}

export function submitPurchaseOrder(
  poId: string,
): Promise<ApiResponse<{ data: PurchaseOrderDto; approval_item_id: string }>> {
  return postJson<{ data: PurchaseOrderDto; approval_item_id: string }>(
    `/api/purchasing/orders/${poId}/submit`,
  );
}

export function cancelPurchaseOrder(
  poId: string,
): Promise<ApiResponse<{ data: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseOrderDto }>(`/api/purchasing/orders/${poId}/cancel`);
}

export function closePurchaseOrder(
  poId: string,
): Promise<ApiResponse<{ data: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseOrderDto }>(`/api/purchasing/orders/${poId}/close`);
}

export function downloadPurchaseOrdersCsv(params: {
  branch_id?: string | null;
  status?: string | null;
  q?: string | null;
  sort?: string | null;
  dir?: "asc" | "desc" | null;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/purchasing/orders/export${qs}`,
    "purchase-orders.csv",
    "Failed to export Purchase Orders CSV.",
  );
}

export interface SendPurchaseOrderEmailPayload {
  recipient_email?: string;
  custom_message?: string;
}

export function sendPurchaseOrderEmail(
  poId: string,
  payload: SendPurchaseOrderEmailPayload,
): Promise<ApiResponse<{ data: PurchaseOrderDto; recipient_email: string }>> {
  return postJson<{ data: PurchaseOrderDto; recipient_email: string }>(
    `/api/purchasing/orders/${poId}/send-email`,
    payload,
  );
}

export interface CreatePurchaseOrderWhatsappLinkPayload {
  recipient_phone?: string;
  custom_message?: string;
  expires_in_days?: number;
}

export interface PurchaseOrderWhatsappLinkResult {
  data: PurchaseOrderDto;
  signed_pdf_url: string;
  expires_at: string;
  whatsapp_url: string | null;
  message_text: string;
  recipient_phone: string | null;
  filename: string;
}

export function createPurchaseOrderWhatsappLink(
  poId: string,
  payload: CreatePurchaseOrderWhatsappLinkPayload,
): Promise<ApiResponse<PurchaseOrderWhatsappLinkResult>> {
  return postJson<PurchaseOrderWhatsappLinkResult>(
    `/api/purchasing/orders/${poId}/whatsapp-link`,
    payload,
  );
}

export function fetchPurchaseOrderPdfBlob(
  poId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/orders/${poId}/pdf`,
    "Failed to load Purchase Order PDF.",
    signal,
  );
}

export async function downloadPurchaseOrderPdf(
  poId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/purchasing/orders/${poId}/pdf`,
    filename,
    "Failed to download Purchase Order PDF.",
  );
}
