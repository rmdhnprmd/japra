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

export type PosPaymentMethod =
  | "CASH"
  | "QRIS"
  | "DEBIT_CARD"
  | "CREDIT_CARD"
  | "TRANSFER"
  | "EWALLET"
  | "SPLIT";

export type PosPaymentCardType =
  | "CASH"
  | "QRIS"
  | "DEBIT"
  | "CREDIT"
  | "TRANSFER"
  | "EWALLET";

export interface PosSelectableCoaDto {
  id: string;
  code: string;
  name: string;
  account_type: string;
}

export interface PosPaymentChannelDto {
  id: string;
  branch_id: string | null;
  branch_name?: string | null;
  code: string;
  name: string;
  payment_method: Exclude<PosPaymentMethod, "SPLIT">;
  card_type: PosPaymentCardType | null;
  clearing_coa_id: string;
  clearing_coa_code?: string | null;
  clearing_coa_name?: string | null;
  settlement_coa_id?: string | null;
  settlement_coa_code?: string | null;
  settlement_coa_name?: string | null;
  mdr_expense_coa_id?: string | null;
  mdr_expense_coa_code?: string | null;
  mdr_expense_coa_name?: string | null;
  mdr_rate_pct: number;
  requires_edc_details: boolean;
  bank_name: string | null;
  terminal_tid: string | null;
  is_active?: boolean;
  sort_order: number;
}

export interface PosUnsettledChannelSummaryDto {
  branch_id: string;
  branch_name: string | null;
  pos_payment_channel_id: string | null;
  channel_code: string | null;
  channel_name: string;
  bank_name: string | null;
  payment_method: string;
  card_type: string | null;
  mdr_rate_pct: number;
  payment_count: number;
  gross_amount: number;
  expected_mdr_amount: number;
  earliest_date: string;
  latest_date: string;
}

export interface PosSettlementBatchDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  pos_payment_channel_id: string;
  channel_code: string | null;
  channel_name: string | null;
  payment_method: string | null;
  card_type: string | null;
  bank_name: string | null;
  settlement_number: string;
  settlement_date: string | null;
  period_from: string | null;
  period_to: string | null;
  settlement_coa_id: string;
  settlement_coa_code: string | null;
  settlement_coa_name: string | null;
  gross_zreport_amount: number;
  expected_mdr_amount: number;
  settled_bank_amount: number;
  actual_mdr_amount: number;
  variance_amount: number;
  status: "DRAFT" | "POSTED" | "REJECTED";
  bank_reference: string | null;
  notes: string | null;
  order_payment_count: number;
  journal_entry_id: string | null;
  journal_number: string | null;
  created_by: string;
  created_by_name: string | null;
  posted_by: string | null;
  posted_by_name: string | null;
  posted_at: string | null;
}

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
