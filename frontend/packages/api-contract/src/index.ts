/**
 * Canonical JapraERP API Contract (v1.0-rc30)
 * Synchronized 1:1 with backend/app/Enums/* (PRD 07 & Tech 02).
 * Subsequent Sprint 1+ DTO extraction will overwrite ./generated.d.ts via `php artisan typescript:transform`.
 */

export const RULE_CODES = [
  "SOD_SELF_APPROVAL",
  "SOD_NO_INDEPENDENT_CHECKER",
  "APPROVAL_RESUBMIT_LIMIT_ESCALATED",
  "STRICT_TA_CREATE_BLOCKED",
  "MANAGER_LIMIT_EXCEEDED",
  "HARD_CAP_EXCEEDED",
  "DEPUTY_CONFLICT_OF_INTEREST",
  "SUBSCRIPTION_READ_ONLY_TA",
  "SUBSCRIPTION_READ_ONLY_BRANCH",
  "SUBSCRIPTION_TRIAL_ENDED",
  "SUBSCRIPTION_HARD_SUSPENDED",
  "MODULE_NOT_IN_PLAN",
  "AUDITOR_EMAIL_REQUIRED",
  "APPROVAL_STATE_CONFLICT",
  "BRANCH_CONTEXT_CHANGED",
  "PERIOD_LOCKED",
  "POS_OFFLINE_QUOTA_EXCEEDED",
  "POS_DEVICE_DECOMMISSIONED",
  "SUPPORT_SESSION_READ_ONLY",
  "REVOKED_MANAGER_PIN_USED_OFFLINE",
  "SINGLE_OWNER_OVERRIDE",
  "SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING",
  "ANOMALY_FLAG_NEEDS_AUDIT",
  "POS_SYNC_DUPLICATE_BATCH",
] as const;

export type RuleCode = (typeof RULE_CODES)[number];

export const SECURITY_ERROR_CODES = [
  "PIN_RESET_COOLING_PERIOD_ACTIVE",
  "MFA_SETUP_REQUIRED",
  "DEVICE_CLOCK_TAMPERED",
  "POS_DEVICE_NOT_REGISTERED",
  "SSO_USER_NOT_PROVISIONED",
  "BRANCH_CONTEXT_MISMATCH",
  "COVER_SHIFT_EXPIRED",
  "PAYROLL_SELF_ACTION_BLOCKED",
  "AUDITOR_SIGN_OFF_REQUIRED",
  "AUDITOR_EMAIL_UNVERIFIED",
  "EMAIL_ALREADY_REGISTERED_GLOBALLY",
] as const;

export type SecurityErrorCode = (typeof SECURITY_ERROR_CODES)[number];

export const PERIOD_LOCK_ERROR_CODES = [
  "PRE_LOCK_POS_OPEN_SHIFT",
  "PRE_LOCK_UNSYNCED_OFFLINE_TX",
  "PRE_LOCK_PENDING_ANOMALIES",
  "REOPEN_WINDOW_EXPIRED",
] as const;

export type PeriodLockErrorCode = (typeof PERIOD_LOCK_ERROR_CODES)[number];

export const COMPLIANCE_WORKFLOW_STATUSES = [
  "REOPEN_REJECTED_BY_COMPLIANCE",
  "AWAITING_AUDITOR_SIGN_OFF",
  "APPROVED_FOR_DISBURSEMENT",
  "REJECTED_BY_AUDITOR",
] as const;

export type ComplianceWorkflowStatus =
  (typeof COMPLIANCE_WORKFLOW_STATUSES)[number];

export const SECURITY_AUDIT_EVENT_TYPES = [
  "TAX_RETROACTIVE_AMENDMENT_REQUIRED",
  "STAFF_CREDENTIAL_RESET_BY_BM",
  "OWNER_PAYROLL_AUDITOR_SIGNED",
  "OWNER_PAYROLL_AUDITOR_REJECTED",
  "QRIS_OFFLINE_ABORT_FALLBACK",
  "QRIS_LATE_SETTLEMENT_CONFLICT",
  "FLAG_MANUAL_CLOCK_CALIBRATED",
] as const;

export type SecurityAuditEventType =
  (typeof SECURITY_AUDIT_EVENT_TYPES)[number];

export type ResponseCategory = "BLOCK" | "ESCALATE" | "EVENT" | "CONTEXT";

export type NextStepActor =
  | "BRANCH_MANAGER"
  | "TENANT_ADMIN"
  | "INDEPENDENT_CHECKER"
  | "NONE";

export type OverridePolicyMode =
  | "NONE"
  | "SINGLE_OWNER_ALLOWED"
  | "AUDITOR_SIGN_OFF_REQUIRED"
  | "HARD_CAP_EXCEEDED";

export interface OverridePolicy {
  mode: OverridePolicyMode;
  can_override: boolean;
  requires_pin_and_reason: boolean;
  notifies_auditor_email: boolean;
}

export interface StructuredBlockPayload {
  rule_code: RuleCode | SecurityErrorCode | PeriodLockErrorCode;
  response_category: ResponseCategory;
  i18n_key: string;
  user_message: string;
  next_step_actor: NextStepActor;
  next_step_actor_candidates?: string[];
  override_policy: OverridePolicy;
  audit_metadata?: Record<string, unknown>;
}

export type EntityType = "UMKM" | "CV" | "PT";
export type SodProfile = "STRICT" | "LIGHT";
export type BusinessUnitType = "RETAIL" | "SERVICES" | "MANUFACTURING" | "AGENCY";
export type ManagerLimitPreset = "CONSERVATIVE" | "MODERATE" | "FLEXIBLE" | "CONFIGURE_LATER";

export interface ApprovalRuleDto {
  transaction_type: string;
  manager_limit: string;
  hard_cap: string;
  branch_sla_business_days: number;
  ta_sla_business_days: number;
}

export interface OnboardingStateDto {
  onboarding_step: number;
  total_steps: 6 | 7;
  is_single_approver_mode: boolean;
  completed: boolean;
  onboarding_completed_at: string | null;
  tenant: {
    id: string;
    legal_name: string;
    display_name: string;
    slug: string;
    entity_type: EntityType;
    sod_profile: SodProfile;
    status: string;
    subscription_tier: string;
    selected_plan_intent: string;
    default_timezone: string;
    auditor_email: string | null;
    auditor_email_status: string;
    has_online_pin: boolean;
    has_sample_data: boolean;
  };
  business_unit: {
    id: string;
    name: string;
    unit_type: BusinessUnitType;
    catalog: {
      core_modules: string[];
      default_addons: string[];
      optional_addons: string[];
      default_roles: string[];
    };
  } | null;
  branch: {
    id: string;
    code: string;
    name: string;
    address: string | null;
    phone_number: string | null;
    timezone: string;
    active_modules: string[];
    active_roles: string[];
  } | null;
  approval_rules: ApprovalRuleDto[];
  invited_staff: Array<{
    id: string;
    full_name: string;
    email: string | null;
    staff_id: string | null;
    username: string | null;
    roles: string[];
    status: string;
  }>;
}

export interface SampleDataPurgeResultDto {
  status: "sample_data_purged";
  tenant_id: string;
  has_sample_data: false;
  total_deleted_rows: number;
  deleted_by_table: Record<string, number>;
}


