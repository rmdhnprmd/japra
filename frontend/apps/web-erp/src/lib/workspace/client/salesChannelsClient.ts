import type {
  SalesChannelConnectionRecord,
  SalesChannelConnectionStatus,
  SalesChannelProvider,
  SalesChannelsOverviewResponse,
} from "@japra/api-contract";
import { apiRequest } from "../../apiClient";
import { buildQueryString } from "./helpers";

async function unwrap<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiRequest<T & { message?: string; error?: string }>(path, init);
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? `Request failed (${res.status})`);
  }
  return res.data;
}

export function fetchSalesChannelsOverview(
  branchId?: string | null,
): Promise<SalesChannelsOverviewResponse> {
  const qs = buildQueryString({ branch_id: branchId || undefined });
  return unwrap<SalesChannelsOverviewResponse>(`/api/channels/overview${qs}`);
}

export function createSalesChannelConnection(payload: {
  branch_id: string;
  provider: SalesChannelProvider;
  external_shop_id: string;
  shop_name?: string;
  access_token: string;
  refresh_token?: string;
  buffer_qty?: number;
}): Promise<{ connection: SalesChannelConnectionRecord }> {
  return unwrap("/api/channels/connections", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSalesChannelConnection(
  connectionId: string,
  payload: {
    buffer_qty?: number;
    status?: SalesChannelConnectionStatus;
    shop_name?: string;
    access_token?: string;
    refresh_token?: string;
  },
): Promise<{ connection: SalesChannelConnectionRecord }> {
  return unwrap(`/api/channels/connections/${connectionId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function upsertChannelSkuMapping(payload: {
  connection_id: string;
  external_sku_id: string;
  external_variant_id?: string | null;
  product_id: string;
  product_uom_id?: string | null;
}): Promise<{ mapping: Record<string, unknown> }> {
  return unwrap("/api/channels/sku-mappings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function resolveUnmappedChannelOrder(
  orderId: string,
): Promise<{ id: string; status: string }> {
  return unwrap(`/api/channels/orders/${orderId}/resolve-mapping`, {
    method: "POST",
  });
}
