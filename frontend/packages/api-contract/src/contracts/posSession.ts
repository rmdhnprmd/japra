import type { CrmVoucherRecord } from "./crm";
import type {
  PosAnomalyResolution,
  PosCatalogProductDto,
  PosDeviceDto,
  PosDeviceStatus,
  PosPaymentChannelDto,
  PosPinVerifierDto,
  PosProductCategoryDto,
  PosQuarantineDecision,
  PosQuotaLeaseDto,
  PosSyncBatchStatus,
  PosSyncFailedItemStatus,
} from "./pos";
import type { PosOrderDto, PosShiftDto } from "./posOrders";

export interface PosBootstrapDto {
  server_time_utc: string;
  tenant: {
    id: string;
    slug: string;
    legal_name?: string | null;
    display_name: string;
    logo_data_url?: string | null;
    status: string;
    subscription_tier: string;
  };
  branch: {
    id: string;
    code: string;
    name: string;
    address?: string | null;
    phone_number?: string | null;
    brand_name?: string | null;
    logo_data_url?: string | null;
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
  payment_channels?: PosPaymentChannelDto[];
  crm_vouchers?: CrmVoucherRecord[];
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
  loyalty_tier_code?: string | null;
  loyalty_tier_name?: string | null;
  point_value_idr?: number;
  earn_rate_per_10k?: number;
  loyalty_status?: "ACTIVE" | "FROZEN";
  lifetime_pos_spend: number;
}
