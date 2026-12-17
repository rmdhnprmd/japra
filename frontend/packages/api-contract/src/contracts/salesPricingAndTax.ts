export type PriceListScopeType =
  | "CUSTOMER_CONTRACT"
  | "CUSTOMER_GROUP"
  | "BRANCH"
  | "GENERAL";

export interface CustomerGroupDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  default_discount_percent: number;
  is_active: boolean;
  customers_count?: number;
  price_lists_count?: number;
  created_at?: string | null;
}

export interface PriceListItemDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  base_uom: string | null;
  default_sell_price: number | null;
  uom_name: string | null;
  min_qty: number;
  unit_price: number;
  discount_percent: number;
  valid_from: string | null;
  valid_to: string | null;
}

export interface PriceListDto {
  id: string;
  code: string;
  name: string;
  scope_type: PriceListScopeType;
  customer_id: string | null;
  customer_name: string | null;
  customer_group_id: string | null;
  customer_group_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  currency_code: string;
  valid_from: string | null;
  valid_to: string | null;
  priority: number;
  is_active: boolean;
  notes: string | null;
  items_count: number;
  created_at?: string | null;
  items?: PriceListItemDto[];
}

export interface PriceResolutionRequestLineDto {
  product_id: string;
  qty: number;
  uom_name?: string | null;
}

export interface PriceResolutionResultDto {
  product_id: string;
  qty: number;
  uom_name: string | null;
  currency_code: string;
  base_unit_price: number;
  discount_percent: number;
  unit_price: number;
  source_tier:
    | "CUSTOMER_CONTRACT"
    | "CUSTOMER_GROUP"
    | "TIERED_VOLUME"
    | "BRANCH"
    | "DEFAULT_PRODUCT"
    | string;
  price_list_id: string | null;
  price_list_code: string | null;
  price_list_name: string | null;
  min_qty_applied: number;
}

export interface NsfpAllocationDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  fiscal_year: number;
  transaction_code: string;
  prefix: string;
  start_number: number;
  end_number: number;
  next_number: number;
  zero_pad_length: number;
  total_quota: number;
  used_count: number;
  remaining_count: number;
  status: "ACTIVE" | "EXHAUSTED" | "CLOSED" | string;
  notes: string | null;
  created_at?: string | null;
}
