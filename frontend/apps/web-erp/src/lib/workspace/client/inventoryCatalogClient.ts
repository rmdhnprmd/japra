import type {
  ProductCategoryDto,
  ProductCategoryIconKey,
  ProductDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, deleteJson, patchJson, postJson } from "./helpers";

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

export function fetchInventoryProducts(params: {
  branch_id?: string | null;
  q?: string;
  category_id?: string | null;
} = {}): Promise<ApiResponse<{ branch_id: string | null; data: ProductDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ branch_id: string | null; data: ProductDto[] }>(`/api/inventory/products${qs}`, {
    method: "GET",
  });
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
