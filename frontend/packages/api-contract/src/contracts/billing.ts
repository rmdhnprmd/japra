import type { QuotaSummaryDto } from "./organization";

export type BillingCycle = "MONTHLY" | "ANNUAL";

export interface PublicPlanDto {
  id: string;
  code: "TRIAL" | "BASIC" | "BUSINESS" | "ENTERPRISE" | "CUSTOM" | string;
  name: string;
  monthly_price_per_branch: number;
  annual_effective_monthly_per_branch: number;
  max_branches: number | null;
  max_business_units: number | null;
  max_pos_devices_per_branch: number | null;
  included_modules: string[];
  self_serve_checkout_enabled: boolean;
}

export interface WorkspaceBillingUsageDto {
  business_units: { used: number; limit: number | null };
  branches: { used: number; limit: number | null };
  users: { used: number; limit: number | null };
  pos_devices: {
    used: number;
    limit_per_branch: number | null;
    effective_limit: number | null;
  };
  storage: {
    used_bytes: number;
    used_mb: number;
    limit_mb: number;
  };
}

export interface WorkspaceSubscriptionInvoiceDto {
  id: string;
  plan_code: string;
  billing_cycle: BillingCycle | string;
  branch_count: number;
  addon_modules: string[];
  invoice_number: string;
  billing_period_start: string;
  billing_period_end: string;
  subtotal_amount: number;
  tax_ppn_amount: number;
  total_amount: number;
  efaktur_serial: string | null;
  status: "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "VOID" | string;
  due_date: string;
  paid_at: string | null;
  xendit_invoice_id: string | null;
  xendit_external_id: string | null;
  xendit_invoice_url: string | null;
  xendit_expires_at: string | null;
  payment_channel: string | null;
  dunning_count: number;
  notes: string | null;
  created_at: string;
}

export interface WorkspaceBillingEntitlementDto {
  module_code: string;
  is_enabled: boolean;
  source: string;
  expires_at: string | null;
}

export interface WorkspaceBillingOverviewDto {
  subscription: {
    tier: string;
    status: string;
    billing_cycle: BillingCycle | string;
    selected_plan_intent: string | null;
    trial_ends_at: string | null;
    trial_days_left: number | null;
    subscription_started_at: string | null;
    current_period_start: string | null;
    current_period_end: string | null;
    grace_period_started_at: string | null;
    dunning_level: number;
    last_dunning_at: string | null;
    has_ever_paid: boolean;
    suspended_at: string | null;
    hard_suspended_at: string | null;
    purge_scheduled_at: string | null;
  };
  usage: WorkspaceBillingUsageDto;
  quotas: QuotaSummaryDto;
  module_entitlements: WorkspaceBillingEntitlementDto[];
  plans: PublicPlanDto[];
  invoices: WorkspaceSubscriptionInvoiceDto[];
  pricing_rules: {
    annual_discount_pct: number;
    ppn_rate: number;
    currency: string;
  };
}

export interface WorkspaceBillingCheckoutPayload {
  plan_code: "BASIC" | "BUSINESS";
  billing_cycle: BillingCycle;
  branch_count?: number;
}

export interface WorkspaceBillingCheckoutResponseDto {
  status: "checkout_created";
  checkout_url: string | null;
  invoice: {
    id: string;
    invoice_number: string;
    plan_code: string;
    billing_cycle: BillingCycle | string;
    branch_count: number;
    billing_period_start: string;
    billing_period_end: string;
    subtotal_amount: number;
    tax_ppn_amount: number;
    total_amount: number;
    status: string;
    due_date: string;
    xendit_invoice_id: string | null;
    xendit_external_id: string | null;
    xendit_invoice_url: string | null;
    xendit_expires_at: string | null;
  };
}
