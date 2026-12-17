import type {
  CreateDraftPrFromReorderPayload,
  CreateDraftTransferFromReorderPayload,
  PaginationMetaDto,
  ReplenishmentItemDto,
  ReplenishmentSummaryDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, downloadCsvBlobFile, postJson } from "./helpers";

export function fetchInventoryReplenishment(params: {
  branch_id?: string | null;
  status?: string;
  q?: string;
  page?: number;
  per_page?: number;
} = {}): Promise<
  ApiResponse<{
    data: ReplenishmentItemDto[];
    summary: ReplenishmentSummaryDto;
    meta: PaginationMetaDto;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: ReplenishmentItemDto[];
    summary: ReplenishmentSummaryDto;
    meta: PaginationMetaDto;
  }>(`/api/inventory/replenishment${qs}`, { method: "GET" });
}

export function downloadReplenishmentCsv(params: {
  branch_id?: string | null;
  status?: string;
  q?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/replenishment/export${qs}`,
    "replenishment-suggestions.csv",
    "Failed to export Replenishment CSV.",
  );
}

export function createDraftPrFromReorder(
  payload: CreateDraftPrFromReorderPayload,
): Promise<ApiResponse<{ data: { id: string; pr_number: string; status: string } }>> {
  return postJson<{ data: { id: string; pr_number: string; status: string } }>(
    "/api/inventory/replenishment/draft-pr",
    payload,
  );
}

export function createDraftTransferFromReorder(
  payload: CreateDraftTransferFromReorderPayload,
): Promise<
  ApiResponse<{ data: { id: string; transfer_number: string; status: string } }>
> {
  return postJson<{ data: { id: string; transfer_number: string; status: string } }>(
    "/api/inventory/replenishment/draft-transfer",
    payload,
  );
}
