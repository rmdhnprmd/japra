export type SalesChannelProvider = "SHOPEE" | "TOKOPEDIA" | "TIKTOK_SHOP";

export type SalesChannelConnectionStatus =
  | "CHANNEL_CONNECTED"
  | "TOKEN_EXPIRED"
  | "DISCONNECTED";

export type SalesChannelOrderStatus =
  | "ORDER_SYNCED"
  | "UNMAPPED_SKU_HOLD"
  | "OUT_OF_STOCK_CONFLICT"
  | "SHIPPED"
  | "PAYOUT_SETTLED"
  | "DISPUTED"
  | "CANCELLED";

export interface SalesChannelConnectionRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  provider: SalesChannelProvider;
  external_shop_id: string;
  shop_name: string | null;
  buffer_qty: number;
  status: SalesChannelConnectionStatus;
  token_expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface ChannelSkuMappingRecord {
  id: string;
  connection_id: string;
  provider: SalesChannelProvider;
  external_shop_id: string;
  external_sku_id: string;
  external_variant_id: string | null;
  product_id: string;
  product_sku: string;
  product_name: string;
  product_uom_id: string | null;
  created_at: string;
}

export interface SalesChannelOrderRecord {
  id: string;
  branch_id: string;
  connection_id: string;
  provider: SalesChannelProvider;
  external_shop_id: string;
  external_order_id: string;
  status: SalesChannelOrderStatus;
  gross_amount: string;
  marketplace_fee_amount: string;
  net_settlement_amount: string;
  settlement_id: string | null;
  tracking_number: string | null;
  journal_entry_id: string | null;
  settled_at: string | null;
  created_at: string;
}

export interface SalesChannelsOverviewResponse {
  summary: {
    connected_count: number;
    mapping_count: number;
    synced_orders: number;
    unmapped_hold_orders: number;
    oos_conflict_orders: number;
    settled_orders: number;
  };
  connections: SalesChannelConnectionRecord[];
  sku_mappings: ChannelSkuMappingRecord[];
  orders: SalesChannelOrderRecord[];
}
