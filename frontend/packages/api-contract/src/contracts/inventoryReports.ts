import type { PaginationMetaDto } from "./common";

export type StockAgingBucketKey = "0_30" | "31_60" | "61_90" | "over_90";

export interface InventoryValuationRowDto {
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  product_id: string;
  sku: string;
  product_name: string;
  category_id: string | null;
  category_name: string | null;
  base_uom: string | null;
  valuation_method?: "AVCO" | "FIFO" | "STANDARD";
  layers_count?: number;
  qty_on_hand: number;
  avg_unit_cost: number;
  total_value: number;
}

export interface InventoryValuationSummaryDto {
  total_skus: number;
  positive_skus: number;
  total_qty: number;
  subledger_total: number;
  gl_inventory_balance: number;
  variance: number;
  is_reconciled: boolean;
}

export interface InventoryValuationReportDto {
  as_of_date: string;
  is_historical: boolean;
  default_valuation_method?: "AVCO" | "FIFO" | "STANDARD";
  branch_id: string | null;
  branch_name: string;
  data: InventoryValuationRowDto[];
  summary: InventoryValuationSummaryDto;
  meta: PaginationMetaDto;
}

export interface InventoryValuationProductSettingDto {
  id: string;
  sku: string;
  name: string;
  base_uom: string | null;
  valuation_method: "AVCO" | "FIFO" | "STANDARD" | null;
  standard_cost: number;
}

export interface InventoryValuationSettingsDto {
  default_valuation_method: "AVCO" | "FIFO" | "STANDARD";
  supported_methods: Array<"AVCO" | "FIFO" | "STANDARD">;
  products: InventoryValuationProductSettingDto[];
}

export interface UpdateInventoryValuationSettingsPayload {
  default_valuation_method?: "AVCO" | "FIFO" | "STANDARD";
  product_overrides?: Array<{
    product_id: string;
    valuation_method: "AVCO" | "FIFO" | "STANDARD" | null;
    standard_cost?: number | null;
  }>;
}

export interface InventoryCostLayerDto {
  id: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  batch_id: string | null;
  batch_number: string | null;
  expiry_date: string | null;
  bin_id: string | null;
  bin_code: string | null;
  source_type: string;
  source_id: string | null;
  received_at: string | null;
  qty_original: number;
  qty_remaining: number;
  unit_cost: number;
  landed_cost_added: number;
  remaining_value: number;
  status: "OPEN" | "EXHAUSTED" | "REVERSED" | string;
}

export interface StockAgingBucketDto {
  key: StockAgingBucketKey;
  label: string;
  sku_count: number;
  total_qty: number;
  total_value: number;
}

export interface StockAgingRowDto {
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  product_id: string;
  sku: string;
  product_name: string;
  category_name: string | null;
  base_uom: string | null;
  qty_on_hand: number;
  avg_unit_cost: number;
  total_value: number;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  age_days: number;
  bucket: StockAgingBucketKey;
  bucket_label: string;
}

export interface StockAgingReportDto {
  as_of_date: string;
  branch_id: string | null;
  branch_name: string;
  buckets: StockAgingBucketDto[];
  data: StockAgingRowDto[];
  meta: PaginationMetaDto;
}
