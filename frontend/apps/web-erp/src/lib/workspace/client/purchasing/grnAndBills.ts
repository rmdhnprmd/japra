import type {
  GoodsReceivedNoteDto,
  GrnDetailDto,
  SupplierBillDetailDto,
  SupplierBillDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "../helpers";

export function fetchGrns(
  branchId?: string | null,
  status?: string | null,
): Promise<ApiResponse<{ data: GoodsReceivedNoteDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId, status });
  return apiRequest<{ data: GoodsReceivedNoteDto[] }>(`/api/purchasing/grn${qs}`, { method: "GET" });
}

export function fetchGrnDetail(
  grnId: string,
): Promise<ApiResponse<{ data: GrnDetailDto }>> {
  return apiRequest<{ data: GrnDetailDto }>(`/api/purchasing/grn/${grnId}`, { method: "GET" });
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

export function fetchSupplierBillDetail(
  billId: string,
): Promise<ApiResponse<{ data: SupplierBillDetailDto }>> {
  return apiRequest<{ data: SupplierBillDetailDto }>(`/api/purchasing/bills/${billId}`, {
    method: "GET",
  });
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
