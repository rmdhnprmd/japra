export type ReplenishmentStatus =
  | "CRITICAL"
  | "LOW"
  | "COVERED_BY_INCOMING"
  | "HEALTHY";

export interface ReplenishmentSurplusBranchDto {
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  surplus_qty: number;
}

export interface ReplenishmentItemDto {
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  product_id: string;
  sku: string;
  product_name: string;
  base_uom: string | null;
  on_hand_qty: number;
  committed_qty: number;
  available_qty: number;
  min_reorder_level: number;
  incoming_po_qty: number;
  incoming_transfer_qty: number;
  projected_qty: number;
  shortfall_qty: number;
  suggested_order_qty: number;
  avg_unit_cost: number;
  estimated_unit_price: number;
  preferred_supplier_id: string | null;
  preferred_supplier_name: string | null;
  surplus_branches: ReplenishmentSurplusBranchDto[];
  status: ReplenishmentStatus;
}

export interface ReplenishmentSummaryDto {
  total_tracked_items: number;
  critical_count: number;
  low_count: number;
  covered_count: number;
  healthy_count: number;
  total_shortfall_qty: number;
}

export interface CreateDraftPrFromReorderPayload {
  branch_id?: string;
  priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  needed_by_date?: string | null;
  notes?: string | null;
  items: Array<{
    product_id: string;
    qty: number;
    preferred_supplier_id?: string | null;
  }>;
}

export interface CreateDraftTransferFromReorderPayload {
  branch_id?: string;
  source_branch_id: string;
  notes?: string | null;
  items: Array<{
    product_id: string;
    qty: number;
  }>;
}
