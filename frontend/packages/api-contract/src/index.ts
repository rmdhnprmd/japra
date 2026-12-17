/**
 * Canonical JapraERP API Contract (v1.0-rc30)
 * Synchronized 1:1 with backend/app/Enums/* (PRD 07 & Tech 02).
 * Subsequent Sprint 1+ DTO extraction will overwrite ./generated.d.ts via `php artisan typescript:transform`.
 *
 * NOTE: Canonical enum arrays below MUST remain directly in src/index.ts because
 * backend/tests/Unit/ApiContractEnumTest.php verifies 1:1 enum parity against this file.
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

export * from "./contracts/common";
export * from "./contracts/onboarding";
export * from "./contracts/rbac";
export * from "./contracts/organization";
export * from "./contracts/members";
export * from "./contracts/workspace";
export * from "./contracts/billing";
export * from "./contracts/controls";
export * from "./contracts/approvals";
export * from "./contracts/dashboard";
export * from "./contracts/inventory";
export * from "./contracts/inventoryAdjustments";
export * from "./contracts/inventoryReplenishment";
export * from "./contracts/inventoryReports";
export * from "./contracts/purchasing";
export * from "./contracts/sales";
export * from "./contracts/finance";
export * from "./contracts/hr";
export * from "./contracts/pos";
export * from "./contracts/notifications";
export * from "./contracts/platform";
export * from "./contracts/compliance";
export * from "./contracts/salesChannels";
export * from "./contracts/manufacturing";
export * from "./contracts/crm";
export * from "./contracts/warehouseAdvanced";
export * from "./contracts/multiCurrency";
export * from "./contracts/projects";
export * from "./contracts/assets";
export * from "./contracts/assetLifecycle";
