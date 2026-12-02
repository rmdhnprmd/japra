import type {
  PosCrmCustomerDto,
  PosOrderDto,
  PosOrderType,
  PosPinVerifierDto,
  PosQuotaLeaseDto,
  PosShiftDto,
} from "@japra/api-contract";

export type PosStoreName =
  | "catalog_items"
  | "offline_orders"
  | "offline_shifts"
  | "held_bills"
  | "pin_verifiers"
  | "device_security_state";

export interface OfflineOrderRecord extends PosOrderDto {
  client_generated_uuid: string;
  pos_shift_id: string;
  pos_shift_client_uuid?: string | null;
  customer_id?: string | null;
  aborted_qris_intent_id?: string | null;
  offline_shift_index?: number;
  manual_clock_calibrated?: boolean;
  sale_synced?: boolean;
  offline_void_uuid?: string | null;
  offline_voided_at?: string | null;
  offline_void_reason?: string | null;
  offline_void_authorizer_id?: string | null;
  offline_void_authorizer_pin_version?: number | null;
  offline_void_requested_by_user_id?: string | null;
  offline_void_sync_status?: "PENDING_SYNC" | "SYNCED_COMMITTED" | null;
  sync_status: "PENDING_SYNC" | "SYNCED_COMMITTED";
  sync_attempts: number;
  last_error?: string | null;
}

export interface OfflineShiftRecord extends PosShiftDto {
  id: string;
  client_generated_uuid: string;
  cash_movements: Array<{
    client_generated_uuid: string;
    event_type: "CASH_IN" | "CASH_OUT";
    amount: number;
    notes: string;
    actor_id?: string | null;
    created_at: string;
    synced?: boolean;
  }>;
  sync_status: "PENDING_SYNC" | "SYNCED_COMMITTED";
  expected_closing_cash_local?: number;
  actual_closing_cash?: number | null;
  variance_resolution?: string | null;
}

export interface HeldBillRecord {
  id: string;
  label: string;
  created_at: string;
  updated_at: string;
  order_type?: PosOrderType;
  order_label?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer?: PosCrmCustomerDto | null;
  cart_discount_amount: number;
  lines: Array<{
    product_id: string;
    sku: string;
    product_name: string;
    uom_name: string;
    conversion_to_base: number;
    qty: number;
    unit_price: number;
    tax_rate: number;
    discount_amount: number;
    note?: string | null;
  }>;
}

export interface StoredPinVerifierRecord extends PosPinVerifierDto {
  pin_role: "MANAGER" | "CASHIER";
  is_revoked: boolean;
}

export interface DeviceSecurityStateRecord<T = unknown> {
  key: string;
  value: T;
  updated_at: string;
}

export interface PosStoredLeaseState {
  lease: PosQuotaLeaseDto | null;
  last_online_sync_at: string;
  offline_closed_shifts_count: number;
  last_seen_monotonic_ms: number;
  manual_clock_offset_ms: number;
  clock_tampered: boolean;
  manual_clock_calibrated: boolean;
  eoek_hash_sha256?: string;
  offline_actor_switched?: boolean;
}
