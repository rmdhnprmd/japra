import type {
  CrmActivityType,
  CrmCustomerActivityRecord,
  CrmLoyaltyAccountRecord,
  CrmLoyaltyEntryType,
  CrmLoyaltyLedgerRecord,
  CrmLoyaltyTierRecord,
  CrmOverviewDto,
  CrmVoucherDiscountType,
  CrmVoucherRecord,
  CrmVoucherValidationResult,
} from "@japra/api-contract";
import { apiRequest } from "../../apiClient";

async function unwrap<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiRequest<T & { message?: string; error?: string }>(path, init);
  if (!res.ok) {
    throw new Error(res.data?.message ?? res.data?.error ?? `Request failed (${res.status})`);
  }
  return res.data;
}

export function fetchCrmOverview(): Promise<{ overview: CrmOverviewDto }> {
  return unwrap("/api/crm/overview");
}

export function fetchLoyaltyTiers(): Promise<{ tiers: CrmLoyaltyTierRecord[] }> {
  return unwrap("/api/crm/tiers");
}

export function createLoyaltyTier(payload: {
  code: string;
  name: string;
  min_lifetime_spend?: number;
  min_points?: number;
  earn_rate_per_10k?: number;
  point_value_idr?: number;
  discount_pct?: number;
  sort_order?: number;
}): Promise<{ tier: CrmLoyaltyTierRecord }> {
  return unwrap("/api/crm/tiers", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchLoyaltyAccounts(search?: string): Promise<{ accounts: CrmLoyaltyAccountRecord[] }> {
  const qs = search && search.trim() !== "" ? `?search=${encodeURIComponent(search.trim())}` : "";
  return unwrap(`/api/crm/loyalty/accounts${qs}`);
}

export function fetchLoyaltyLedger(customerId?: string): Promise<{ ledger: CrmLoyaltyLedgerRecord[] }> {
  const qs = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : "";
  return unwrap(`/api/crm/loyalty/ledger${qs}`);
}

export function mutateLoyaltyPoints(payload: {
  customer_id: string;
  branch_id?: string;
  entry_type: CrmLoyaltyEntryType;
  points?: number;
  order_amount?: number;
  source_type?: "POS_ORDER" | "SALES_INVOICE" | "MANUAL" | "PROMO";
  notes?: string;
}): Promise<{ account: CrmLoyaltyAccountRecord; ledger_entry: { id: string; journal_entry_id: string | null } }> {
  return unwrap("/api/crm/loyalty/mutate", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchVouchers(): Promise<{ vouchers: CrmVoucherRecord[] }> {
  return unwrap("/api/crm/vouchers");
}

export function createVoucher(payload: {
  code: string;
  name: string;
  discount_type: CrmVoucherDiscountType;
  discount_value: number;
  min_order_amount?: number;
  max_discount_amount?: number | null;
  usage_limit_total?: number | null;
  usage_limit_per_customer?: number | null;
  min_tier_id?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}): Promise<{ voucher: CrmVoucherRecord }> {
  return unwrap("/api/crm/vouchers", { method: "POST", body: JSON.stringify(payload) });
}

export function validateVoucherCode(payload: {
  code: string;
  order_amount: number;
  customer_id?: string;
}): Promise<{ validation: CrmVoucherValidationResult }> {
  return unwrap("/api/crm/vouchers/validate", { method: "POST", body: JSON.stringify(payload) });
}

export function redeemVoucherCode(payload: {
  code: string;
  order_amount: number;
  customer_id?: string;
  branch_id?: string;
  source_type?: "POS_ORDER" | "SALES_INVOICE" | "MANUAL";
}): Promise<{ redemption: { id: string; code: string; discount_applied: number; net_amount: number } }> {
  return unwrap("/api/crm/vouchers/redeem", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchCustomerActivities(customerId?: string): Promise<{ activities: CrmCustomerActivityRecord[] }> {
  const qs = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : "";
  return unwrap(`/api/crm/activities${qs}`);
}

export function createCustomerActivity(payload: {
  customer_id: string;
  branch_id?: string;
  activity_type: CrmActivityType;
  subject: string;
  notes?: string;
  outcome?: string;
  next_follow_up_at?: string | null;
}): Promise<{ activity: CrmCustomerActivityRecord }> {
  return unwrap("/api/crm/activities", { method: "POST", body: JSON.stringify(payload) });
}
