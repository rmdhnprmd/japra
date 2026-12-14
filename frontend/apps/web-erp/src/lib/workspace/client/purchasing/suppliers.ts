import type { PaginationMetaDto, SupplierDetailDto, SupplierDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadCsvBlobFile,
  patchJson,
  postJson,
} from "../helpers";

export interface FetchSuppliersParams {
  q?: string;
  status?: "active" | "deleted";
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export function fetchSuppliers(
  params?: string | FetchSuppliersParams,
): Promise<ApiResponse<{ data: SupplierDto[]; pagination?: PaginationMetaDto; deleted_count?: number }>> {
  const resolved: FetchSuppliersParams =
    typeof params === "string" ? { q: params } : (params ?? {});
  const qs = buildQueryString({
    q: resolved.q?.trim() || undefined,
    status: resolved.status && resolved.status !== "active" ? resolved.status : undefined,
    page: resolved.page,
    per_page: resolved.per_page,
    sort: resolved.sort || undefined,
    dir: resolved.sort ? resolved.dir : undefined,
  });
  return apiRequest<{ data: SupplierDto[]; pagination?: PaginationMetaDto; deleted_count?: number }>(
    `/api/purchasing/suppliers${qs}`,
    { method: "GET" },
  );
}

export function fetchSupplierDetail(
  supplierId: string,
): Promise<ApiResponse<{ data: SupplierDetailDto }>> {
  return apiRequest<{ data: SupplierDetailDto }>(`/api/purchasing/suppliers/${supplierId}`, {
    method: "GET",
  });
}

export function createSupplier(payload: {
  branch_id?: string;
  code: string;
  name: string;
  avatar_data_url?: string | null;
  pic_name: string;
  contact_email?: string;
  phone_number?: string;
  tax_id_npwp?: string;
  address: string;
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
  avatar_data_url?: string | null;
  pic_name?: string;
  contact_email?: string | null;
  phone_number?: string | null;
  tax_id_npwp?: string | null;
  address?: string;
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

export function restoreSupplier(
  supplierId: string,
  branchId?: string,
): Promise<ApiResponse<{ status: string; data: SupplierDto }>> {
  return postJson<{ status: string; data: SupplierDto }>(
    `/api/purchasing/suppliers/${supplierId}/restore`,
    branchId ? { branch_id: branchId } : {},
  );
}

export function downloadSuppliersCsv(params: {
  q?: string | null;
  status?: "active" | "deleted";
  sort?: string | null;
  dir?: "asc" | "desc" | null;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({
    q: params.q?.trim() || undefined,
    status: params.status && params.status !== "active" ? params.status : undefined,
    sort: params.sort || undefined,
    dir: params.sort ? params.dir : undefined,
  });
  return downloadCsvBlobFile(
    `/api/purchasing/suppliers/export${qs}`,
    "suppliers.csv",
    "Failed to export Suppliers CSV.",
  );
}
