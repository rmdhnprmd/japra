import type { SupplierDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "../helpers";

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
