import type {
  CustomerGroupDto,
  PriceListDto,
  PriceListScopeType,
  PriceResolutionRequestLineDto,
  PriceResolutionResultDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "./helpers";

export function fetchCustomerGroups(params?: {
  active_only?: boolean;
}): Promise<ApiResponse<{ data: CustomerGroupDto[] }>> {
  const qs = buildQueryString({
    active_only: params?.active_only ? "1" : undefined,
  });
  return apiRequest<{ data: CustomerGroupDto[] }>(
    `/api/sales/customer-groups${qs}`,
    { method: "GET" },
  );
}

export function createCustomerGroup(payload: {
  code: string;
  name: string;
  description?: string | null;
  default_discount_percent?: number;
  is_active?: boolean;
}): Promise<ApiResponse<{ data: CustomerGroupDto }>> {
  return postJson<{ data: CustomerGroupDto }>(
    "/api/sales/customer-groups",
    payload,
  );
}

export function updateCustomerGroup(
  groupId: string,
  payload: Partial<{
    code: string;
    name: string;
    description: string | null;
    default_discount_percent: number;
    is_active: boolean;
  }>,
): Promise<ApiResponse<{ data: CustomerGroupDto }>> {
  return patchJson<{ data: CustomerGroupDto }>(
    `/api/sales/customer-groups/${groupId}`,
    payload,
  );
}

export function deleteCustomerGroup(
  groupId: string,
): Promise<ApiResponse<{ status: string; id: string }>> {
  return deleteJson<{ status: string; id: string }>(
    `/api/sales/customer-groups/${groupId}`,
  );
}

export function fetchPriceLists(params?: {
  scope_type?: PriceListScopeType | "ALL";
  currency_code?: string;
  active_only?: boolean;
  q?: string;
}): Promise<ApiResponse<{ data: PriceListDto[] }>> {
  const qs = buildQueryString({
    scope_type:
      params?.scope_type && params.scope_type !== "ALL"
        ? params.scope_type
        : undefined,
    currency_code: params?.currency_code || undefined,
    active_only: params?.active_only ? "1" : undefined,
    q: params?.q?.trim() || undefined,
  });
  return apiRequest<{ data: PriceListDto[] }>(`/api/sales/price-lists${qs}`, {
    method: "GET",
  });
}

export interface PriceListItemPayload {
  product_id: string;
  uom_name?: string | null;
  min_qty?: number;
  unit_price: number;
  discount_percent?: number;
  valid_from?: string | null;
  valid_to?: string | null;
}

export function createPriceList(payload: {
  code: string;
  name: string;
  scope_type: PriceListScopeType;
  customer_id?: string | null;
  customer_group_id?: string | null;
  branch_id?: string | null;
  currency_code?: string;
  valid_from?: string | null;
  valid_to?: string | null;
  priority?: number;
  is_active?: boolean;
  notes?: string | null;
  items?: PriceListItemPayload[];
}): Promise<ApiResponse<{ data: PriceListDto }>> {
  return postJson<{ data: PriceListDto }>("/api/sales/price-lists", payload);
}

export function updatePriceList(
  priceListId: string,
  payload: Partial<{
    name: string;
    scope_type: PriceListScopeType;
    customer_id: string | null;
    customer_group_id: string | null;
    branch_id: string | null;
    currency_code: string;
    valid_from: string | null;
    valid_to: string | null;
    priority: number;
    is_active: boolean;
    notes: string | null;
    items: PriceListItemPayload[];
  }>,
): Promise<ApiResponse<{ data: PriceListDto }>> {
  return patchJson<{ data: PriceListDto }>(
    `/api/sales/price-lists/${priceListId}`,
    payload,
  );
}

export function deletePriceList(
  priceListId: string,
): Promise<ApiResponse<{ status: string; id: string }>> {
  return deleteJson<{ status: string; id: string }>(
    `/api/sales/price-lists/${priceListId}`,
  );
}

export function resolveSalesPrices(payload: {
  branch_id?: string | null;
  customer_id?: string | null;
  currency_code?: string;
  as_of_date?: string;
  lines: PriceResolutionRequestLineDto[];
}): Promise<ApiResponse<{ data: PriceResolutionResultDto[] }>> {
  return apiRequest<{ data: PriceResolutionResultDto[] }>(
    "/api/sales/price-lists/resolve",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}
