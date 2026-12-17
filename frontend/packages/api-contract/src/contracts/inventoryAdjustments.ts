import type { DocumentTraceDto } from "./common";

export type StockAdjustmentReasonCode =
  | "DAMAGED"
  | "EXPIRED"
  | "SHRINKAGE"
  | "INTERNAL_USE"
  | "SAMPLE"
  | "FOUND";

export type StockAdjustmentStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "CANCELLED";

export interface StockAdjustmentLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  batch_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
  bin_id?: string | null;
  bin_code?: string | null;
  qty_delta: number;
  unit_cost: number;
  value_impact: number;
  notes: string | null;
}

export interface StockAdjustmentDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code?: string | null;
  branch_unit_name?: string | null;
  adjustment_number: string;
  adjustment_date: string | null;
  reason_code: StockAdjustmentReasonCode;
  status: StockAdjustmentStatus;
  total_value_impact: number;
  notes: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  cancelled_at: string | null;
  created_at: string | null;
  created_by_name: string | null;
  approved_by_name: string | null;
  approval_item_id?: string | null;
  approval_status?: string | null;
  decision_notes?: string | null;
  lines: StockAdjustmentLineDto[];
  trace?: DocumentTraceDto | null;
}

export interface StockAdjustmentLineInput {
  product_id: string;
  qty_delta: number;
  batch_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
  bin_id?: string | null;
  allocation_strategy?: "FEFO" | "FIFO" | null;
  notes?: string | null;
}

export interface StoreStockAdjustmentPayload {
  branch_id?: string;
  adjustment_date?: string;
  reason_code: StockAdjustmentReasonCode;
  notes?: string | null;
  lines: StockAdjustmentLineInput[];
}
