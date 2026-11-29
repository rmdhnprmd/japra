import type { ProductCategoryIconKey } from "./inventory";

export type PosDeviceStatus = "ACTIVE" | "LOCKED_OFFLINE" | "DECOMMISSIONED";

export type PosShiftStatus = "OPEN" | "CLOSED" | "FORCE_CLOSED" | "EXCEPTION_RAISED";

export type PosSyncBatchStatus =
  | "RECEIVED"
  | "PROCESSING"
  | "COMMITTED"
  | "PARTIAL_FAILED"
  | "FAILED"
  | "RESOLVED"
  | "QUARANTINED";

export type PosSyncFailedItemStatus =
  | "FAILED_PENDING"
  | "RESUBMITTED"
  | "RESOLVED_COMMITTED"
  | "DISCARDED_SUSPENSE";

export type PosSyncResolutionAction =
  | "RETRY_MASTER_SYNC"
  | "EDIT_RESUBMIT"
  | "DISCARD_SUSPENSE";

export type PosAnomalyResolution =
  | "AUDITED_ACCEPTED"
  | "CHARGED_TO_STAFF_RECEIVABLE"
  | "RESOLVED_REFUNDED"
  | "RESOLVED_CASH_REVERSED";

export type PosQuarantineDecision =
  | "FORCE_COMMIT_TO_ACTIVE_LEDGER"
  | "REJECT_AND_WRITE_OFF"
  | "RECONCILE_WITH_ADJUSTMENT";

export type PosReturnCondition = "AVAILABLE_STOCK" | "DAMAGED_QUARANTINE";

export type PosPaymentMethod = "CASH" | "QRIS" | "DEBIT_CARD" | "TRANSFER" | "SPLIT";

export type PosOrderType = "DIRECT" | "DINE_IN" | "TAKEAWAY" | "DELIVERY";

export interface PosProductCategoryDto {
  id: string;
  name: string;
  slug: string;
  icon_key: ProductCategoryIconKey;
  sort_order: number;
}

export interface PosQuotaLeaseDto {
  device_id: string;
  tenant_id?: string;
  branch_id: string;
  issued_at: string;
  expires_at: string;
  max_shifts: number;
  max_hours: number;
  void_max_items_per_shift?: number;
  void_max_amount_per_shift?: number;
  discount_max_pct?: number;
  discount_max_amount_per_shift?: number;
  token_ttl_days?: number;
  max_offline_void_items?: number;
  max_offline_void_amount?: number;
  max_offline_discount_pct?: number;
  max_offline_discount_amount?: number;
  signature: string;
}

export interface PosDeviceDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code: string | null;
  device_name: string;
  is_sandbox: boolean;
  status: PosDeviceStatus;
  eoek_last4: string | null;
  eoek_version: number;
  pending_queue_count?: number;
  oldest_unsynced_tx_at?: string | null;
  last_synced_at?: string | null;
  token_expires_at: string | null;
  last_shift_status?: string | null;
  active_cashier_name?: string | null;
  decommissioned_at?: string | null;
  decommission_reason?: string | null;
  open_shift?: {
    id: string;
    shift_number: string;
    is_cover_shift: boolean;
    cover_shift_expires_at: string | null;
    cashier_name: string | null;
    opened_at: string | null;
  } | null;
}

export interface PosPairDeviceResultDto {
  device: PosDeviceDto;
  eoek: string;
  device_token: string;
  quota_lease: PosQuotaLeaseDto;
}

export interface PosPinVerifierDto {
  user_id: string;
  full_name: string;
  staff_id: string | null;
  pin_verifiers_version: number;
  salt: string;
  iterations: number;
  verifier_hash: string;
  rotated_at: string | null;
}

export interface PosCatalogUomDto {
  id: string;
  uom_name: string;
  conversion_to_base: number;
  barcode: string | null;
  sell_price: number;
}

export interface PosCatalogProductDto {
  id: string;
  category_id: string | null;
  category_name: string | null;
  category_icon_key: ProductCategoryIconKey | null;
  sku: string;
  barcode: string | null;
  name: string;
  short_description: string | null;
  image_data_url: string | null;
  base_uom: string;
  sell_price: number;
  tax_rate: number;
  is_stock_tracked: boolean;
  on_hand_qty: number;
  available_qty: number;
  uoms: PosCatalogUomDto[];
}

export * from "./posOrders";
export * from "./posSession";
