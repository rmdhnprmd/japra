import type { PurchaseOrderDetailDto, PurchaseOrderDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export function fetchPurchaseOrders(params: {
  branch_id?: string | null;
  status?: string | null;
  receivable_only?: string | null;
} = {}): Promise<ApiResponse<{ data: PurchaseOrderDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: PurchaseOrderDto[] }>(`/api/purchasing/orders${qs}`, { method: "GET" });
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
  expected_delivery_date?: string | null;
  notes?: string;
  lines: Array<{
    product_id: string;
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
  expected_delivery_date?: string | null;
  notes?: string | null;
  lines?: Array<{
    product_id: string;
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
