import type {
  PurchasingWithholdingCertificateDto,
  PurchasingWithholdingMappingDto,
  PurchasingWithholdingPresetDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "../helpers";

export function fetchPurchasingWithholdingMappings(): Promise<
  ApiResponse<{
    data: PurchasingWithholdingMappingDto[];
    statutory_presets: PurchasingWithholdingPresetDto[];
  }>
> {
  return apiRequest<{
    data: PurchasingWithholdingMappingDto[];
    statutory_presets: PurchasingWithholdingPresetDto[];
  }>("/api/purchasing/withholding-taxes/mappings", { method: "GET" });
}

export function seedPurchasingWithholdingDefaults(): Promise<
  ApiResponse<{ created_count: number; message: string }>
> {
  return postJson<{ created_count: number; message: string }>(
    "/api/purchasing/withholding-taxes/seed-defaults",
  );
}

export function fetchPurchasingWithholdingCertificates(params: {
  branch_id?: string | null;
  period_ym?: string | null;
  tax_category?: string | null;
  status?: string | null;
  q?: string | null;
} = {}): Promise<ApiResponse<{ data: PurchasingWithholdingCertificateDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: PurchasingWithholdingCertificateDto[] }>(
    `/api/purchasing/withholding-taxes/certificates${qs}`,
    { method: "GET" },
  );
}

export function updatePurchasingWithholdingCertificate(
  certificateId: string,
  payload: {
    certificate_number?: string;
    certificate_date?: string;
    status?: "DRAFT" | "ISSUED" | "REPORTED" | "VOID";
    notes?: string | null;
  },
): Promise<ApiResponse<{ data: PurchasingWithholdingCertificateDto }>> {
  return patchJson<{ data: PurchasingWithholdingCertificateDto }>(
    `/api/purchasing/withholding-taxes/certificates/${certificateId}`,
    payload,
  );
}
