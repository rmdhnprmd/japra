import type {
  BranchTransferDestinationDto,
  BranchTransferDto,
  CreditNoteDto,
  DeliveryOrderDetailDto,
  DeliveryOrderDto,
  PaginationMetaDto,
  StockMovementDto,
  StockOpnameDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  fetchPdfBlob,
  patchJson,
  postJson,
  type PdfBlobResult,
} from "./helpers";

export type StockMovementSortKey =
  | "occurred_at"
  | "branch"
  | "sku"
  | "movement_type"
  | "reference_type"
  | "qty"
  | "unit_cost"
  | "balance_after";

export function fetchStockMovements(params: {
  branch_id?: string | null;
  product_id?: string | null;
  movement_type?: string | null;
  limit?: number;
  page?: number;
  per_page?: number;
  sort?: StockMovementSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<
  ApiResponse<{ data: StockMovementDto[]; pagination?: PaginationMetaDto }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: StockMovementDto[];
    pagination?: PaginationMetaDto;
  }>(`/api/inventory/movements${qs}`, {
    method: "GET",
  });
}

export function downloadStockMovementsCsv(params: {
  branch_id?: string | null;
  product_id?: string | null;
  movement_type?: string | null;
  sort?: StockMovementSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/movements/export${qs}`,
    "stock-movements.csv",
    "Failed to export Stock Movements CSV.",
  );
}

export function fetchStockOpnames(branchId?: string | null): Promise<ApiResponse<{ data: StockOpnameDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: StockOpnameDto[] }>(`/api/inventory/opnames${qs}`, { method: "GET" });
}

export function downloadStockOpnamesCsv(params: {
  branch_id?: string | null;
  status?: string;
  q?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/opnames/export${qs}`,
    "stock-opnames.csv",
    "Failed to export Stock Opnames CSV.",
  );
}

export function fetchStockOpnamePdfBlob(
  opnameId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/inventory/opnames/${opnameId}/pdf`,
    "Failed to load Stock Opname PDF.",
    signal,
  );
}

export function downloadStockOpnamePdf(
  opnameId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/inventory/opnames/${opnameId}/pdf`,
    filename,
    "Failed to download Stock Opname PDF.",
  );
}

export function fetchStockOpnameDetail(
  opnameId: string,
): Promise<ApiResponse<{ data: StockOpnameDto }>> {
  return apiRequest<{ data: StockOpnameDto }>(
    `/api/inventory/opnames/${opnameId}`,
    { method: "GET" },
  );
}

export function startStockOpname(payload: {
  branch_id?: string;
  notes?: string;
}): Promise<ApiResponse<{ data: StockOpnameDto }>> {
  return postJson<{ data: StockOpnameDto }>("/api/inventory/opnames", payload);
}

export function recordOpnameLines(
  opnameId: string,
  lines: Array<{ product_id: string; counted_qty: number; notes?: string }>,
): Promise<ApiResponse<{ data: StockOpnameDto }>> {
  return postJson<{ data: StockOpnameDto }>(`/api/inventory/opnames/${opnameId}/lines`, { lines });
}

export function submitStockOpname(
  opnameId: string,
): Promise<ApiResponse<{ data: StockOpnameDto; approval_item_id: string }>> {
  return postJson<{ data: StockOpnameDto; approval_item_id: string }>(
    `/api/inventory/opnames/${opnameId}/submit`,
  );
}

export function cancelStockOpname(
  opnameId: string,
): Promise<ApiResponse<{ data: StockOpnameDto }>> {
  return postJson<{ data: StockOpnameDto }>(
    `/api/inventory/opnames/${opnameId}/cancel`,
  );
}

export function fetchBranchTransfers(branchId?: string | null): Promise<
  ApiResponse<{
    destination_branches?: BranchTransferDestinationDto[];
    data: BranchTransferDto[];
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{
    destination_branches?: BranchTransferDestinationDto[];
    data: BranchTransferDto[];
  }>(`/api/inventory/transfers${qs}`, { method: "GET" });
}

export function downloadBranchTransfersCsv(params: {
  branch_id?: string | null;
  status?: string;
  q?: string;
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/transfers/export${qs}`,
    "branch-transfers.csv",
    "Failed to export Branch Transfers CSV.",
  );
}

export function fetchBranchTransferPdfBlob(
  transferId: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/inventory/transfers/${transferId}/pdf`,
    "Failed to load Branch Transfer PDF.",
    signal,
  );
}

export function downloadBranchTransferPdf(
  transferId: string,
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/inventory/transfers/${transferId}/pdf`,
    filename,
    "Failed to download Branch Transfer PDF.",
  );
}

export function fetchBranchTransferDetail(
  transferId: string,
): Promise<ApiResponse<{ data: BranchTransferDto }>> {
  return apiRequest<{ data: BranchTransferDto }>(
    `/api/inventory/transfers/${transferId}`,
    { method: "GET" },
  );
}

export function createBranchTransfer(payload: {
  origin_branch_id?: string;
  destination_branch_id: string;
  transfer_scope: "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";
  bap_attachment_key?: string | null;
  notes?: string;
  lines: Array<{
    product_id: string;
    requested_qty: number;
    batch_id?: string | null;
    batch_number?: string | null;
    expiry_date?: string | null;
    bin_id?: string | null;
    notes?: string;
  }>;
}): Promise<ApiResponse<{ data: BranchTransferDto }>> {
  return postJson<{ data: BranchTransferDto }>("/api/inventory/transfers", payload);
}

export function dispatchBranchTransfer(
  transferId: string,
): Promise<ApiResponse<{ data: BranchTransferDto }>> {
  return postJson<{ data: BranchTransferDto }>(`/api/inventory/transfers/${transferId}/dispatch`);
}

export function receiveBranchTransfer(
  transferId: string,
  payload: {
    shortage_resolution?: "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF";
    over_receive_resolution?: "RETURN_EXCESS" | "ACCEPT_EXCESS";
    resolution_notes?: string;
    lines: Array<{
      line_id: string;
      received_qty: number;
      bin_id?: string | null;
      batch_number?: string | null;
      expiry_date?: string | null;
    }>;
  },
): Promise<ApiResponse<{ data: BranchTransferDto }>> {
  return postJson<{ data: BranchTransferDto }>(`/api/inventory/transfers/${transferId}/receive`, payload);
}

export type DeliveryOrderSortKey =
  | "do_number"
  | "customer"
  | "fulfillment"
  | "dispatched_at"
  | "dispatched_by"
  | "status";

export function fetchDeliveryOrders(params: {
  branch_id?: string | null;
  q?: string;
  status?: string;
  page?: number;
  per_page?: number;
  sort?: DeliveryOrderSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<
  ApiResponse<{
    data: DeliveryOrderDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>
> {
  const qs = buildQueryString(params);
  return apiRequest<{
    data: DeliveryOrderDto[];
    pagination?: PaginationMetaDto;
    status_counts?: Record<string, number>;
  }>(`/api/inventory/delivery-orders${qs}`, {
    method: "GET",
  });
}

export function downloadDeliveryOrdersCsv(params: {
  branch_id?: string | null;
  q?: string;
  status?: string;
  sort?: DeliveryOrderSortKey | null;
  dir?: "asc" | "desc";
} = {}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/inventory/delivery-orders/export${qs}`,
    "delivery-orders.csv",
    "Failed to export Delivery Orders CSV.",
  );
}

export function fetchDeliveryOrderDetail(
  deliveryOrderId: string,
): Promise<ApiResponse<{ data: DeliveryOrderDetailDto }>> {
  return apiRequest<{ data: DeliveryOrderDetailDto }>(
    `/api/inventory/delivery-orders/${deliveryOrderId}`,
    { method: "GET" },
  );
}

export function dispatchDeliveryOrder(payload: {
  branch_id?: string;
  sales_order_id: string;
  courier_name?: string;
  tracking_number?: string;
  notes?: string;
  resolution_mode?: "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";
  lines?: Array<{
    sales_order_line_id: string;
    qty: number;
    batch_id?: string | null;
    bin_id?: string | null;
    allocation_strategy?: "FEFO" | "FIFO" | null;
  }>;
}): Promise<ApiResponse<{ data: DeliveryOrderDto }>> {
  return postJson<{ data: DeliveryOrderDto }>("/api/inventory/delivery-orders", payload);
}

export function updateDeliveryOrderLogistics(
  deliveryOrderId: string,
  payload: {
    courier_name?: string | null;
    tracking_number?: string | null;
    notes?: string | null;
  },
): Promise<ApiResponse<{ data: DeliveryOrderDto }>> {
  return patchJson<{ data: DeliveryOrderDto }>(
    `/api/inventory/delivery-orders/${deliveryOrderId}/logistics`,
    payload,
  );
}

export type DeliveryOrderPdfFormat = "a4" | "dot_matrix";

export function fetchDeliveryOrderPdfBlob(
  deliveryOrderId: string,
  format: DeliveryOrderPdfFormat = "a4",
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchPdfBlob(
    `/api/inventory/delivery-orders/${deliveryOrderId}/pdf?format=${format}`,
    "Failed to load Delivery Order PDF.",
    signal,
  );
}

export async function downloadDeliveryOrderPdf(
  deliveryOrderId: string,
  filename: string,
  format: DeliveryOrderPdfFormat = "a4",
): Promise<{ ok: boolean; error?: string }> {
  return downloadPdfBlobFile(
    `/api/inventory/delivery-orders/${deliveryOrderId}/pdf?format=${format}`,
    filename,
    "Failed to download Delivery Order PDF.",
  );
}

export function receiveSalesReturn(
  creditNoteId: string,
  payload?: { notes?: string },
): Promise<ApiResponse<{ data: CreditNoteDto }>> {
  return postJson<{ data: CreditNoteDto }>(
    `/api/inventory/delivery-orders/returns/${creditNoteId}/receive`,
    payload ?? {},
  );
}
