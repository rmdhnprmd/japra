import type { PaginationMetaDto } from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString } from "./helpers";

export interface FetchSalesDocumentsParams {
  branch_id?: string | null;
  status?: string | null;
  q?: string;
  page?: number;
  per_page?: number;
  sort?: string | null;
  dir?: "asc" | "desc";
}

export interface SalesDocumentListPayload<TDto, TSummary = undefined> {
  data: TDto[];
  pagination?: PaginationMetaDto;
  status_counts?: Record<string, number>;
  summary?: TSummary;
}

/**
 * Fetches a paginated sales document list using the shared filter query contract.
 */
export function fetchSalesDocumentList<TDto, TSummary = undefined>(
  endpoint: string,
  params?: string | null | FetchSalesDocumentsParams,
): Promise<ApiResponse<SalesDocumentListPayload<TDto, TSummary>>> {
  const resolved: FetchSalesDocumentsParams =
    typeof params === "string" || params === null || params === undefined
      ? { branch_id: params }
      : params;

  const qs = buildQueryString({
    branch_id: resolved.branch_id,
    status:
      resolved.status && resolved.status !== "ALL" ? resolved.status : undefined,
    q: resolved.q?.trim() || undefined,
    page: resolved.page,
    per_page: resolved.per_page,
    sort: resolved.sort || undefined,
    dir: resolved.sort ? resolved.dir : undefined,
  });

  return apiRequest<SalesDocumentListPayload<TDto, TSummary>>(`${endpoint}${qs}`, {
    method: "GET",
  });
}
