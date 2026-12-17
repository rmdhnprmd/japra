export type CrmLoyaltyEntryType =
  | "EARN"
  | "REDEEM"
  | "ADJUST_ADD"
  | "ADJUST_DEDUCT"
  | "EXPIRE";

export type CrmVoucherDiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

export type CrmActivityType =
  | "CALL"
  | "MEETING"
  | "EMAIL"
  | "WHATSAPP"
  | "FOLLOW_UP"
  | "RETENTION_NOTE";

export interface CrmOverviewDto {
  enrolled_members: number;
  total_points_outstanding: number;
  active_vouchers: number;
  total_voucher_redemptions: number;
  upcoming_follow_ups: number;
}

export interface CrmLoyaltyTierRecord {
  id: string;
  code: string;
  name: string;
  min_lifetime_spend: number;
  min_points: number;
  earn_rate_per_10k: number;
  point_value_idr: number;
  discount_pct: number;
  points_expiry_days?: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface CrmLoyaltyAccountRecord {
  id: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  customer_phone: string | null;
  tier_id: string | null;
  tier_code: string | null;
  tier_name: string | null;
  point_value_idr: number;
  points_balance: number;
  lifetime_points_earned: number;
  lifetime_points_redeemed: number;
  lifetime_spend: number;
  status: "ACTIVE" | "FROZEN";
  last_activity_at: string | null;
}

export interface CrmLoyaltyLedgerRecord {
  id: string;
  customer_id: string;
  customer_name: string;
  branch_id: string | null;
  entry_type: CrmLoyaltyEntryType;
  points_delta: number;
  balance_after: number;
  monetary_value: number;
  source_type: string;
  source_id: string | null;
  journal_entry_id: string | null;
  notes: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface CrmVoucherRecord {
  id: string;
  code: string;
  name: string;
  discount_type: CrmVoucherDiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit_total: number | null;
  usage_limit_per_customer: number | null;
  used_count: number;
  min_tier_id: string | null;
  min_tier_name: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export interface CrmVoucherValidationResult {
  ok: true;
  voucher_id: string;
  code: string;
  discount_amount: number;
  net_amount: number;
}

export interface CrmCustomerActivityRecord {
  id: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  branch_id: string | null;
  activity_type: CrmActivityType;
  subject: string;
  notes: string | null;
  outcome: string | null;
  next_follow_up_at: string | null;
  created_at: string;
}
