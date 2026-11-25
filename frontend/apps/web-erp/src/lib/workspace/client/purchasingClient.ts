import type {
  GoodsReceivedNoteDto,
  PurchaseOrderDto,
  SupplierBillDto,
  SupplierDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "./helpers";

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

export function updateSupplier(
  supplierId: string,
  payload: Record<string, unknown>,
): Promise<ApiResponse<{ data: SupplierDto; bank_change_submitted?: boolean }>> {
  return patchJson<{ data: SupplierDto; bank_change_submitted?: boolean }>(
    `/api/purchasing/suppliers/${supplierId}`,
    payload,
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
    ordered_qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}): Promise<ApiResponse<{ data: PurchaseOrderDto }>> {
  return postJson<{ data: PurchaseOrderDto }>("/api/purchasing/orders", payload);
}

export function submitPurchaseOrder(
  poId: string,
): Promise<ApiResponse<{ data: PurchaseOrderDto; approval_item_id: string }>> {
  return postJson<{ data: PurchaseOrderDto; approval_item_id: string }>(
    `/api/purchasing/orders/${poId}/submit`,
  );
}

export function fetchGrns(branchId?: string | null): Promise<ApiResponse<{ data: GoodsReceivedNoteDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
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

export function fetchSupplierBills(branchId?: string | null): Promise<ApiResponse<{ data: SupplierBillDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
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
  lines: Array<{ description: string; qty: number; unit_price: number; tax_rate?: number }>;
}): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return postJson<{ data: SupplierBillDto }>("/api/purchasing/bills", payload);
}

export function submitSupplierBill(
  billId: string,
): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  return postJson<{ data: SupplierBillDto }>(`/api/purchasing/bills/${billId}/submit`);
}
