import type {
  GoodsReceivedNoteDto,
  PurchaseOrderDto,
  SupplierBillDto,
  SupplierDto,
} from "@japra/api-contract";
import { apiRequest, getApiBaseUrl, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "./helpers";

export function fetchSuppliers(q?: string): Promise<ApiResponse<{ data: SupplierDto[] }>> {
  const qs = buildQueryString({ q });
  return apiRequest<{ data: SupplierDto[] }>(`/api/purchasing/suppliers${qs}`, { method: "GET" });
}

export function createSupplier(payload: {
  branch_id?: string;
  code: string;
  name: string;
  contact_email?: string;
  phone_number?: string;
  tax_id_npwp?: string;
  payment_terms_days?: number;
  bank_code?: string;
  bank_account_number?: string;
  bank_account_holder?: string;
}): Promise<ApiResponse<{ data: SupplierDto }>> {
  return postJson<{ data: SupplierDto }>("/api/purchasing/suppliers", payload);
}

export interface UpdateSupplierPayload {
  branch_id?: string;
  name?: string;
  contact_email?: string | null;
  phone_number?: string | null;
  tax_id_npwp?: string | null;
  payment_terms_days?: number;
  bank_code?: string | null;
  bank_account_number?: string | null;
  bank_account_holder?: string | null;
}

export function updateSupplier(
  supplierId: string,
  payload: UpdateSupplierPayload,
): Promise<ApiResponse<{ data: SupplierDto; bank_change_submitted?: boolean }>> {
  return patchJson<{ data: SupplierDto; bank_change_submitted?: boolean }>(
    `/api/purchasing/suppliers/${supplierId}`,
    payload,
  );
}

export function deleteSupplier(
  supplierId: string,
  branchId?: string,
): Promise<ApiResponse<{ status: string; supplier_id: string }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return deleteJson<{ status: string; supplier_id: string }>(
    `/api/purchasing/suppliers/${supplierId}${qs}`,
  );
}

export function fetchPurchaseOrders(params: {
  branch_id?: string | null;
  status?: string | null;
  receivable_only?: string | null;
} = {}): Promise<ApiResponse<{ data: PurchaseOrderDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: PurchaseOrderDto[] }>(`/api/purchasing/orders${qs}`, { method: "GET" });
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

export async function downloadPurchaseOrderPdf(
  poId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const url = `${getApiBaseUrl()}/api/purchasing/orders/${poId}/pdf`;
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/pdf, application/json" },
      credentials: "include",
      cache: "no-store",
    });

    if (!response.ok) {
      let message = "Failed to download Purchase Order PDF.";
      try {
        const body = (await response.json()) as { message?: string };
        if (typeof body.message === "string" && body.message.trim().length > 0) {
          message = body.message;
        }
      } catch {
        // fallback message
      }
      return { ok: false, error: message };
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to download Purchase Order PDF.",
    };
  }
}

export function fetchGrns(
  branchId?: string | null,
  status?: string | null,
): Promise<ApiResponse<{ data: GoodsReceivedNoteDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId, status });
  return apiRequest<{ data: GoodsReceivedNoteDto[] }>(`/api/purchasing/grn${qs}`, { method: "GET" });
}

export function recordGrn(payload: {
  branch_id?: string;
  purchase_order_id: string;
  vendor_delivery_no?: string;
  notes?: string;
  lines: Array<{
    purchase_order_line_id: string;
    received_qty: number;
    damaged_qty?: number;
    notes?: string;
  }>;
}): Promise<ApiResponse<{ data: GoodsReceivedNoteDto; cogs_variance_total: number }>> {
  return postJson<{ data: GoodsReceivedNoteDto; cogs_variance_total: number }>(
    "/api/purchasing/grn",
    payload,
  );
}

export function reverseGrn(
  grnId: string,
  payload: { reason: string },
): Promise<ApiResponse<{ data: GoodsReceivedNoteDto; reversal_journal_number: string | null }>> {
  return postJson<{ data: GoodsReceivedNoteDto; reversal_journal_number: string | null }>(
    `/api/purchasing/grn/${grnId}/reverse`,
    payload,
  );
}

export function fetchSupplierBills(
  branchId?: string | null,
  status?: string | null,
): Promise<ApiResponse<{ data: SupplierBillDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId, status: status || undefined });
  return apiRequest<{ data: SupplierBillDto[] }>(`/api/purchasing/bills${qs}`, { method: "GET" });
}

export function createSupplierBill(payload: {
  branch_id?: string;
  supplier_id: string;
  purchase_order_id?: string | null;
  vendor_invoice_no?: string;
  tax_invoice_no?: string;
  due_date: string;
  notes?: string;
  lines: Array<{
    purchase_order_line_id?: string;
    product_id?: string;
    description: string;
    qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return postJson<{ data: SupplierBillDto }>("/api/purchasing/bills", payload);
}

export interface UpdateSupplierBillPayload {
  supplier_id?: string;
  purchase_order_id?: string | null;
  vendor_invoice_no?: string | null;
  tax_invoice_no?: string | null;
  due_date?: string;
  notes?: string | null;
  lines?: Array<{
    purchase_order_line_id?: string;
    product_id?: string;
    description: string;
    qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}

export function updateSupplierBill(
  billId: string,
  payload: UpdateSupplierBillPayload,
): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return patchJson<{ data: SupplierBillDto }>(`/api/purchasing/bills/${billId}`, payload);
}

export function submitSupplierBill(
  billId: string,
): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return postJson<{ data: SupplierBillDto }>(`/api/purchasing/bills/${billId}/submit`);
}

export function cancelSupplierBill(
  billId: string,
): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return postJson<{ data: SupplierBillDto }>(`/api/purchasing/bills/${billId}/cancel`);
}
