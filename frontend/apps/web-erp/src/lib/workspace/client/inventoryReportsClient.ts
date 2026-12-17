import type {
  InventoryCostLayerDto,
  InventoryValuationReportDto,
  InventoryValuationSettingsDto,
  PaginationMetaDto,
  StockAgingReportDto,
  UpdateInventoryValuationSettingsPayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  type PdfBlobResult,
} from "./helpers";

export function fetchInventoryValuationReport(params: {
  branch_id?: string | null;
  as_of_date?: string;
  q?: string;
  category_id?: string;
  page?: number;
  per_page?: number;
} = {}): Promise<ApiResponse<InventoryValuationReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<InventoryValuationReportDto>(
    `/api/inventory/reports/valuation${qs}`,
    { method: "GET" },
  );
}

export function downloadInventoryValuationCsv(params: {
  branch_id?: string | null;
  as_of_date?: string;
  q?: string;
  category_id?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/reports/valuation/export${qs}`,
    "inventory-valuation.csv",
    "Failed to export Inventory Valuation CSV.",
  );
}

export function fetchInventoryValuationPdfBlob(
  params: {
    branch_id?: string | null;
    as_of_date?: string;
    q?: string;
    category_id?: string;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/inventory/reports/valuation/pdf${qs}`,
    "Failed to load Inventory Valuation PDF.",
    signal,
  );
}

export function downloadInventoryValuationPdf(
  params: {
    branch_id?: string | null;
    as_of_date?: string;
    q?: string;
    category_id?: string;
  } = {},
  filename?: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/inventory/reports/valuation/pdf${qs}`,
    filename ?? `inventory-valuation-${params.as_of_date ?? "report"}.pdf`,
    "Failed to download Inventory Valuation PDF.",
  );
}

export function fetchStockAgingReport(params: {
  branch_id?: string | null;
  as_of_date?: string;
  q?: string;
  bucket?: string;
  page?: number;
  per_page?: number;
} = {}): Promise<ApiResponse<StockAgingReportDto>> {
  const qs = buildQueryString(params);
  return apiRequest<StockAgingReportDto>(`/api/inventory/reports/aging${qs}`, {
    method: "GET",
  });
}

export function downloadStockAgingCsv(params: {
  branch_id?: string | null;
  as_of_date?: string;
  q?: string;
  bucket?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/reports/aging/export${qs}`,
    "stock-aging.csv",
    "Failed to export Stock Aging CSV.",
  );
}

export function fetchInventoryValuationSettings(): Promise<ApiResponse<InventoryValuationSettingsDto>> {
  return apiRequest<InventoryValuationSettingsDto>("/api/inventory/valuation-settings", {
    method: "GET",
  });
}

export function updateInventoryValuationSettings(
  payload: UpdateInventoryValuationSettingsPayload,
): Promise<ApiResponse<{ default_valuation_method: string; message: string }>> {
  return patchJson<{ default_valuation_method: string; message: string }>(
    "/api/inventory/valuation-settings",
    payload,
  );
}

export function fetchInventoryCostLayers(params: {
  branch_id?: string | null;
  product_id?: string;
  status?: string;
  page?: number;
  per_page?: number;
} = {}): Promise<ApiResponse<{ data: InventoryCostLayerDto[]; pagination?: PaginationMetaDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: InventoryCostLayerDto[]; pagination?: PaginationMetaDto }>(
    `/api/inventory/cost-layers${qs}`,
    { method: "GET" },
  );
}
