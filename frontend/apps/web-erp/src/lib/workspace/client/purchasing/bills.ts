import type {
  PaginationMetaDto,
  SupplierBillDetailDto,
  SupplierBillDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadAttachmentBlobFile,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postFormData,
  postJson,
  type PdfBlobResult,
} from "../helpers";

export function fetchSupplierBills(
  params: {
    branch_id?: string | null;
    status?: string | null;
    q?: string | null;
    page?: number | null;
    per_page?: number | null;
    sort?: string | null;
    dir?: "asc" | "desc" | null;
  } = {},
): Promise<
  ApiResponse<{
    data: SupplierBillDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: SupplierBillDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>(`/api/purchasing/bills${qs}`, { method: "GET" });
}

export function downloadSupplierBillsCsv(params: {
  branch_id?: string | null;
  status?: string | null;
  q?: string | null;
  sort?: string | null;
  dir?: "asc" | "desc" | null;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/purchasing/bills/export${qs}`,
    "supplier-bills.csv",
    "Failed to export Supplier Bills CSV.",
  );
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
  is_vat_creditable?: boolean;
  currency_code?: string;
  exchange_rate?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: "PPH_23" | "PPH_4_2" | "PPH_22" | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number | null;
  pph_withheld_amount?: number | null;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  due_date: string;
  notes?: string;
  lines: Array<{
    purchase_order_line_id?: string;
    product_id?: string;
    project_id?: string | null;
    line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX";
    is_asset_capex?: boolean;
    capex_asset_coa_code?: string | null;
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
  is_vat_creditable?: boolean;
  currency_code?: string;
  exchange_rate?: number;
  cost_center_id?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  pph_tax_mapping_id?: string | null;
  pph_tax_category?: "PPH_23" | "PPH_4_2" | "PPH_22" | null;
  pph_tax_object_code?: string | null;
  pph_tax_rate?: number | null;
  pph_dpp_amount?: number | null;
  pph_withheld_amount?: number | null;
  pph_certificate_number?: string | null;
  pph_certificate_date?: string | null;
  due_date?: string;
  notes?: string | null;
  lines?: Array<{
    purchase_order_line_id?: string;
    product_id?: string;
    project_id?: string | null;
    line_category?: "INVENTORY" | "EXPENSE" | "ASSET_CAPEX";
    is_asset_capex?: boolean;
    capex_asset_coa_code?: string | null;
    description: string;
    qty: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}

export function capitalizeSupplierBillAssets(
  billId: string,
  payload: {
    category?: string;
    location_label?: string;
    useful_life_months?: number;
    depreciation_method?: "STRAIGHT_LINE" | "DECLINING_BALANCE" | "UNITS_OF_PRODUCTION";
    fiscal_group?: string;
    fiscal_depreciation_method?: "FISCAL_STRAIGHT_LINE" | "FISCAL_DECLINING_BALANCE";
  } = {},
): Promise<
  ApiResponse<{
    created_count: number;
    existing_count: number;
    assets: Array<{ id: string; asset_code: string; asset_tag: string; name: string }>;
    bill: SupplierBillDto | null;
  }>
> {
  return postJson(`/api/purchasing/bills/${billId}/capitalize-assets`, payload);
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

export function fetchSupplierBillPdfBlob(
  billId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/purchasing/bills/${billId}/pdf`,
    "Failed to load Supplier Bill PDF.",
    signal,
  );
}

export async function downloadSupplierBillPdf(
  billId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/purchasing/bills/${billId}/pdf`,
    filename,
    "Failed to download Supplier Bill PDF.",
  );
}

export function uploadSupplierBillAttachment(
  billId: string,
  file: File,
): Promise<ApiResponse<{ data: SupplierBillDto }>> {
  const form = new FormData();
  form.append("attachment", file);
  return postFormData<{ data: SupplierBillDto }>(
    `/api/purchasing/bills/${billId}/attachment`,
    form,
  );
}

export function downloadSupplierBillAttachment(
  billId: string,
  billNumber: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadAttachmentBlobFile(
    `/api/purchasing/bills/${billId}/attachment`,
    `${billNumber}-invoice`,
    "Failed to download supplier bill attachment.",
  );
}

