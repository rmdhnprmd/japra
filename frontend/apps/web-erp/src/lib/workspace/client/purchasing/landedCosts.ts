import type {
  LandedCostVoucherDto,
  PaginationMetaDto,
  StoreLandedCostPayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "../helpers";

export function fetchLandedCosts(params: {
  branch_id?: string | null;
  status?: string | null;
  q?: string | null;
  page?: number | null;
  per_page?: number | null;
} = {}): Promise<ApiResponse<{ data: LandedCostVoucherDto[]; pagination?: PaginationMetaDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: LandedCostVoucherDto[]; pagination?: PaginationMetaDto }>(
    `/api/purchasing/landed-costs${qs}`,
    { method: "GET" },
  );
}

export function fetchLandedCostDetail(
  voucherId: string,
): Promise<ApiResponse<{ data: LandedCostVoucherDto }>> {
  return apiRequest<{ data: LandedCostVoucherDto }>(`/api/purchasing/landed-costs/${voucherId}`, {
    method: "GET",
  });
}

export function createLandedCostVoucher(
  payload: StoreLandedCostPayload,
): Promise<ApiResponse<{ data: LandedCostVoucherDto }>> {
  return postJson<{ data: LandedCostVoucherDto }>("/api/purchasing/landed-costs", payload);
}

export function postLandedCostVoucher(
  voucherId: string,
  lineWeights?: Record<string, number>,
): Promise<ApiResponse<{ data: LandedCostVoucherDto }>> {
  return postJson<{ data: LandedCostVoucherDto }>(
    `/api/purchasing/landed-costs/${voucherId}/post`,
    lineWeights ? { line_weights: lineWeights } : {},
  );
}

export function cancelLandedCostVoucher(
  voucherId: string,
): Promise<ApiResponse<{ data: LandedCostVoucherDto }>> {
  return postJson<{ data: LandedCostVoucherDto }>(`/api/purchasing/landed-costs/${voucherId}/cancel`);
}
