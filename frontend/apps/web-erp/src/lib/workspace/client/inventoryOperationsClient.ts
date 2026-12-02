import type {
  BranchTransferDestinationDto,
  BranchTransferDto,
  CreditNoteDto,
  DeliveryOrderDto,
  StockMovementDto,
  StockOpnameDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export function fetchStockMovements(params: {
  branch_id?: string | null;
  product_id?: string | null;
  movement_type?: string | null;
  limit?: number;
} = {}): Promise<ApiResponse<{ data: StockMovementDto[] }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: StockMovementDto[] }>(`/api/inventory/movements${qs}`, {
    method: "GET",
  });
}

export function fetchStockOpnames(branchId?: string | null): Promise<ApiResponse<{ data: StockOpnameDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: StockOpnameDto[] }>(`/api/inventory/opnames${qs}`, { method: "GET" });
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

export function createBranchTransfer(payload: {
  origin_branch_id?: string;
  destination_branch_id: string;
  transfer_scope: "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";
  bap_attachment_key?: string | null;
  notes?: string;
  lines: Array<{ product_id: string; requested_qty: number; notes?: string }>;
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
    lines: Array<{ line_id: string; received_qty: number }>;
  },
): Promise<ApiResponse<{ data: BranchTransferDto }>> {
  return postJson<{ data: BranchTransferDto }>(`/api/inventory/transfers/${transferId}/receive`, payload);
}

export function fetchDeliveryOrders(
  branchId?: string | null,
): Promise<ApiResponse<{ data: DeliveryOrderDto[] }>> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest<{ data: DeliveryOrderDto[] }>(`/api/inventory/delivery-orders${qs}`, {
    method: "GET",
  });
}

export function dispatchDeliveryOrder(payload: {
  branch_id?: string;
  sales_order_id: string;
  courier_name?: string;
  tracking_number?: string;
  notes?: string;
  resolution_mode?: "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";
  lines?: Array<{ sales_order_line_id: string; qty: number }>;
}): Promise<ApiResponse<{ data: DeliveryOrderDto }>> {
  return postJson<{ data: DeliveryOrderDto }>("/api/inventory/delivery-orders", payload);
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
