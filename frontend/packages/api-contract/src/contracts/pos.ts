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

export interface PosShiftEventDto {
  id: string;
  event_type: string;
  amount: number;
  notes: string | null;
  created_at: string | null;
}

export interface PosShiftDto {
  id: string;
  branch_id?: string;
  branch_name?: string | null;
  device_id?: string;
  device_name?: string | null;
  shift_number: string;
  client_generated_uuid?: string;
  cashier_user_id: string;
  cashier_name: string | null;
  is_cover_shift: boolean;
  cover_shift_reason: string | null;
  cover_shift_expires_at: string | null;
  status: PosShiftStatus;
  opening_cash_float: number;
  expected_closing_cash?: number;
  actual_closing_cash?: number | null;
  closing_cash_variance?: number | null;
  variance_resolution?: string | null;
  opened_at: string | null;
  closed_at?: string | null;
  closed_by_name?: string | null;
  events?: PosShiftEventDto[];
}

export interface PosOrderLineDto {
  id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  uom_name: string;
  qty: number;
  unit_price_snapshot: number;
  tax_rate_snapshot?: number;
  discount_amount?: number;
  line_total: number;
  note?: string | null;
}

export interface PosOrderDto {
  id: string;
  branch_id?: string;
  branch_name?: string | null;
  pos_shift_id?: string;
  shift_number?: string | null;
  shift_status?: PosShiftStatus | null;
  device_id?: string;
  cashier_user_id?: string;
  cashier_name?: string | null;
  client_generated_uuid: string;
  receipt_number: string;
  payment_method: PosPaymentMethod;
  order_type?: PosOrderType;
  order_label?: string | null;
  subtotal_amount: number;
  discount_amount: number;
  tax_amount: number;
  service_charge_amount: number;
  total_amount: number;
  transaction_timestamp: string | null;
  is_offline_origin?: boolean;
  is_voided: boolean;
  void_reason?: string | null;
  refund_count?: number;
  lines: PosOrderLineDto[];
}

export interface PosQrisIntentDto {
  intent_id: string;
  payment_transaction_id: string;
  xendit_id: string;
  xendit_external_id: string;
  status: "PENDING" | "SETTLED" | "EXPIRED" | "FAILED" | "REFUNDED";
  gross_amount: number;
  fee_amount: number;
  net_amount: number;
  qr_string: string | null;
  expires_at: string | null;
  paid_at: string | null;
  pos_order_id: string | null;
  receipt_number: string | null;
  conflict_detected: boolean;
}

export interface PosRefundDto {
  id: string;
  refund_number: string;
  pos_order_id: string;
  stock_condition: string;
  refund_method: string;
  refund_amount: number;
  tax_reversal_amount: number;
  status: string;
  reason: string;
  created_at: string;
  order?: { id: string; receipt_number: string; payment_method: string } | null;
  requester?: { id: string; full_name: string } | null;
}

export interface PosBootstrapDto {
  server_time_utc: string;
  tenant: {
    id: string;
    slug: string;
    display_name: string;
    status: string;
    subscription_tier: string;
  };
  branch: {
    id: string;
    code: string;
    name: string;
    timezone: string;
    tax_scheme: string;
    tax_rate: number;
    service_charge_rate: number;
    is_tax_inclusive: boolean;
    offline_sales_limit_hours: number;
    crm_enabled: boolean;
  };
  device: {
    id: string;
    device_name: string;
    is_sandbox: boolean;
    status: PosDeviceStatus;
    eoek_version: number;
    eoek_last4: string | null;
    token_expires_at: string | null;
    server_rsa_public_key: string;
  };
  actor: {
    id: string;
    full_name: string;
    staff_id: string | null;
    roles: string[];
    is_tenant_admin: boolean;
    is_pure_cashier: boolean;
  };
  offline_quota_lease: PosQuotaLeaseDto;
  verifiers_version: number;
  revoked_manager_ids: string[];
  manager_pin_verifiers: PosPinVerifierDto[];
  cashier_pin_verifiers: PosPinVerifierDto[];
  categories: PosProductCategoryDto[];
  catalog: PosCatalogProductDto[];
  active_shift: PosShiftDto | null;
  shift_orders: PosOrderDto[];
}

export interface PosHeartbeatResultDto {
  status: string;
  server_time_utc: string;
  token_expires_at: string | null;
  tenant_status: string;
  verifiers_version: number;
  revoked_manager_ids: string[];
  committed_client_uuids: string[];
  resolved_client_uuids: string[];
  quarantined_acknowledged_uuids: string[];
}

export interface PosSyncBatchSummaryDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  device_id: string;
  device_name: string | null;
  batch_idempotency_key: string;
  status: PosSyncBatchStatus;
  failed_reason: string | null;
  received_at: string | null;
  committed_at: string | null;
  receipt_count: number;
}

export interface PosSyncFailedItemDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  device_id: string;
  device_name: string | null;
  pos_sync_inbox_id: string;
  client_generated_uuid: string;
  receipt_number: string;
  error_code: string;
  failure_reason: string;
  item_status: PosSyncFailedItemStatus;
  resolution_action: string | null;
  approval_item_id: string | null;
  payload: Record<string, unknown>;
  created_at: string | null;
  resolved_at: string | null;
}

export interface PosAnomalyAuditDto {
  id: string;
  branch_id: string;
  branch?: { id: string; code: string; name: string } | null;
  pos_order_id: string | null;
  order?: { id: string; receipt_number: string; total_amount: number; payment_method: string } | null;
  cashier?: { id: string; full_name: string; staff_id: string | null } | null;
  resolver?: { id: string; full_name: string } | null;
  rule_code: string;
  severity: string;
  discrepancy_amount: number;
  status: "PENDING_AUDIT" | PosAnomalyResolution;
  details: Record<string, unknown>;
  resolution_notes: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface PosOpnameReviewDto {
  id: string;
  branch_id: string;
  branch?: { id: string; code: string; name: string } | null;
  opname?: { id: string; opname_number: string } | null;
  product?: { id: string; sku: string; name: string; base_uom: string } | null;
  order?: { id: string; receipt_number: string } | null;
  offline_qty_delta: number;
  status: "PENDING_REVIEW" | "ACCEPTED_NET_ZERO" | "ADJUSTMENT_POSTED";
  resolution_notes: string | null;
  created_at: string;
}

export interface PosQuarantinedBatchDto {
  id: string;
  branch_id: string;
  branch?: { id: string; code: string; name: string } | null;
  device?: { id: string; device_name: string; status: string } | null;
  quarantine_batch_id: string;
  reason_code: string;
  status: "PENDING_REVIEW" | PosQuarantineDecision;
  receipt_count: number;
  total_amount: number;
  notes: string | null;
  created_at: string;
  items?: Array<{
    id: string;
    client_generated_uuid: string;
    receipt_number: string;
    reason_code: string;
    status: string;
  }>;
}

export interface PosCrmCustomerDto {
  id: string;
  code: string;
  name: string;
  phone_number: string | null;
  loyalty_points: number;
  lifetime_pos_spend: number;
}
