import type { DocumentTraceDto } from "./common";

export type ProductCategoryIconKey =
  | "food"
  | "drink"
  | "coffee"
  | "bakery"
  | "grocery"
  | "retail"
  | "service"
  | "general"
  | "electronics"
  | "fashion"
  | "beauty"
  | "health"
  | "home"
  | "hardware"
  | "automotive"
  | "stationery";

export interface ProductCategoryDto {
  id: string;
  name: string;
  slug: string;
  icon_key: ProductCategoryIconKey;
  sort_order: number;
  products_count?: number;
  is_sample_data?: boolean;
}

export interface ProductUomDto {
  id: string;
  uom_name: string;
  conversion_to_base: number;
  barcode: string | null;
  sell_price_override: number | null;
}

export interface BranchProductStockDto {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  on_hand_qty: number;
  committed_qty: number;
  available_qty: number;
  in_transit_qty: number;
  avg_unit_cost: number;
  min_reorder_level: number;
  rack_location: string | null;
  branch_sell_price_override: number | null;
  is_low_stock: boolean;
}

export type InventoryValuationMethod = "AVCO" | "FIFO" | "STANDARD";

export interface ProductDto {
  id: string;
  business_unit_id: string;
  category_id: string | null;
  category_name: string | null;
  category_icon_key: ProductCategoryIconKey | null;
  sku: string;
  barcode: string | null;
  name: string;
  short_description: string | null;
  image_data_url: string | null;
  base_uom: string;
  default_sell_price: number;
  tax_rate: number;
  is_stock_tracked: boolean;
  track_batches?: boolean;
  track_batch_expiry?: boolean;
  use_bins?: boolean;
  valuation_method?: InventoryValuationMethod | null;
  standard_cost?: number;
  unit_weight_kg?: number;
  is_sample_data: boolean;
  deleted_at?: string | null;
  uoms: ProductUomDto[];
  stocks: BranchProductStockDto[];
}

export interface StockMovementDto {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  batch_id?: string | null;
  batch_number?: string | null;
  bin_id?: string | null;
  bin_code?: string | null;
  movement_type: string;
  valuation_method?: InventoryValuationMethod | string | null;
  reference_type: string;
  reference_id: string;
  qty: number;
  unit_cost: number;
  balance_after: number;
  occurred_at: string | null;
  is_sample_data: boolean;
}

export interface StockOpnameLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  counted_at_snapshot_qty: number;
  counted_qty: number;
  adjustment_variance: number;
  unit_cost_snapshot: number;
  variance_value: number;
  counted_at: string | null;
  notes: string | null;
}

export interface StockOpnameDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code?: string | null;
  branch_unit_name?: string | null;
  opname_number: string;
  status: string;
  notes: string | null;
  started_at: string | null;
  submitted_at: string | null;
  approved_at?: string | null;
  decided_at?: string | null;
  created_at?: string | null;
  created_by_name: string | null;
  approved_by_name: string | null;
  lines: StockOpnameLineDto[];
  trace?: DocumentTraceDto | null;
}

export interface BranchTransferLineDto {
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
  destination_bin_id?: string | null;
  destination_bin_code?: string | null;
  requested_qty: number;
  dispatched_qty: number;
  received_qty: number;
  unit_cost_snapshot: number;
  notes?: string | null;
}

export interface BranchTransferDestinationDto {
  id: string;
  code: string;
  name: string;
  unit_name: string;
  unit_type: string | null;
}

export interface BranchTransferDto {
  id: string;
  transfer_number: string;
  transfer_scope: "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";
  status: string;
  origin_branch_id: string;
  origin_branch_name: string | null;
  origin_branch_code?: string | null;
  origin_unit_name?: string | null;
  destination_branch_id: string;
  destination_branch_name: string | null;
  destination_branch_code?: string | null;
  destination_unit_name?: string | null;
  bap_attachment_key: string | null;
  notes: string | null;
  shortage_resolution: string | null;
  over_receive_resolution: string | null;
  resolution_notes: string | null;
  dispatched_by_id: string | null;
  created_by_name?: string | null;
  dispatched_by_name: string | null;
  received_by_name: string | null;
  resolved_by_name?: string | null;
  dispatched_at: string | null;
  received_at: string | null;
  resolved_at?: string | null;
  created_at: string | null;
  lines: BranchTransferLineDto[];
  trace?: DocumentTraceDto | null;
}
