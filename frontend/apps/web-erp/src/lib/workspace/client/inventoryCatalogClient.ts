import type {
  InventoryValuationMethod,
  PaginationMetaDto,
  ProductCategoryDto,
  ProductCategoryIconKey,
  ProductDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  deleteJson,
  downloadCsvBlobFile,
  patchJson,
  postJson,
} from "./helpers";

export interface UpsertProductUomInput {
  uom_name: string;
  conversion_to_base: number;
  barcode?: string | null;
  sell_price_override?: number | null;
}

export interface CreateInventoryProductPayload {
  branch_id?: string;
  category_id?: string | null;
  sku: string;
  barcode?: string | null;
  name: string;
  short_description?: string | null;
  image_data_url?: string | null;
  base_uom?: string;
  default_sell_price: number;
  tax_rate?: number;
  is_stock_tracked?: boolean;
  track_batches?: boolean;
  track_batch_expiry?: boolean;
  use_bins?: boolean;
  valuation_method?: InventoryValuationMethod | null;
  standard_cost?: number;
  unit_weight_kg?: number;
  min_reorder_level?: number;
  rack_location?: string | null;
  branch_sell_price_override?: number | null;
  uoms?: UpsertProductUomInput[];
}

export interface UpdateInventoryProductPayload {
  branch_id?: string;
  category_id?: string | null;
  name?: string;
  barcode?: string | null;
  short_description?: string | null;
  image_data_url?: string | null;
  base_uom?: string;
  default_sell_price?: number;
  tax_rate?: number;
  is_stock_tracked?: boolean;
  track_batches?: boolean;
  track_batch_expiry?: boolean;
  use_bins?: boolean;
  valuation_method?: InventoryValuationMethod | null;
  standard_cost?: number;
  unit_weight_kg?: number;
  min_reorder_level?: number;
  rack_location?: string | null;
  branch_sell_price_override?: number | null;
  uoms?: UpsertProductUomInput[];
}

export function fetchProductCategories(): Promise<ApiResponse<{ data: ProductCategoryDto[] }>> {
  return apiRequest<{ data: ProductCategoryDto[] }>("/api/inventory/product-categories", {
    method: "GET",
  });
}

export function createProductCategory(payload: {
  name: string;
  icon_key: ProductCategoryIconKey;
  sort_order?: number;
}): Promise<ApiResponse<{ data: ProductCategoryDto }>> {
  return postJson<{ data: ProductCategoryDto }>("/api/inventory/product-categories", payload);
}

export function updateProductCategory(
  categoryId: string,
  payload: {
    name?: string;
    icon_key?: ProductCategoryIconKey;
    sort_order?: number;
  },
): Promise<ApiResponse<{ data: ProductCategoryDto }>> {
  return patchJson<{ data: ProductCategoryDto }>(
    `/api/inventory/product-categories/${categoryId}`,
    payload,
  );
}

export function deleteProductCategory(
  categoryId: string,
): Promise<ApiResponse<{ status: string; category_id: string }>> {
  return deleteJson<{ status: string; category_id: string }>(
    `/api/inventory/product-categories/${categoryId}`,
  );
}

export type ProductListSortKey =
  | "sku"
  | "name"
  | "base_uom"
  | "on_hand"
  | "avg_cost"
  | "sell_price"
  | "rack"
  | "status";

export interface InventoryProductsSummaryDto {
  active_skus: number;
  tracked_skus: number;
  non_stock_skus: number;
  total_stock_value: number;
  healthy_skus: number;
  at_risk_skus: number;
  low_stock_skus: number;
  out_of_stock_skus: number;
  in_transit_skus: number;
  in_transit_value: number;
}

export interface InventoryProductsResponse {
  branch_id: string | null;
  data: ProductDto[];
  pagination?: PaginationMetaDto;
  status_counts?: Record<string, number>;
  summary?: InventoryProductsSummaryDto;
}

export function fetchInventoryProducts(params: {
  branch_id?: string | null;
  q?: string;
  category_id?: string | null;
  status?: string;
  page?: number;
  per_page?: number;
  sort?: ProductListSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<ApiResponse<InventoryProductsResponse>> {
  const qs = buildQueryString(params);
  return apiRequest<InventoryProductsResponse>(`/api/inventory/products${qs}`, {
    method: "GET",
  });
}

export function downloadInventoryProductsCsv(params: {
  branch_id?: string | null;
  q?: string;
  category_id?: string | null;
  status?: string;
  sort?: ProductListSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/products/export${qs}`,
    "products.csv",
    "Failed to export Products CSV.",
  );
}

export function fetchInventoryProductDetail(
  productId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ branch_id: string | null; data: ProductDto }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ branch_id: string | null; data: ProductDto }>(
    `/api/inventory/products/${productId}${qs}`,
    { method: "GET" },
  );
}

export function createInventoryProduct(
  payload: CreateInventoryProductPayload,
): Promise<ApiResponse<{ data: ProductDto }>> {
  return postJson<{ data: ProductDto }>("/api/inventory/products", payload);
}

export function updateInventoryProduct(
  productId: string,
  payload: UpdateInventoryProductPayload,
): Promise<ApiResponse<{ data: ProductDto }>> {
  return patchJson<{ data: ProductDto }>(`/api/inventory/products/${productId}`, payload);
}

export function archiveInventoryProduct(
  productId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ status: string; product_id: string }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return deleteJson<{ status: string; product_id: string }>(
    `/api/inventory/products/${productId}${qs}`,
  );
}

export function restoreInventoryProduct(
  productId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ status: string; data: ProductDto }>> {
  return postJson<{ status: string; data: ProductDto }>(
    `/api/inventory/products/${productId}/restore`,
    branchId ? { branch_id: branchId } : {},
  );
}
