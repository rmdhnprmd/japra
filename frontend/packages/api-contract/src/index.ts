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

// ============================================================================
// Sprint 2A: WorkspaceContext, RBAC, 9 Task Markers, Units/Branches, Members, & Profile Security
// ============================================================================

export const TASK_MARKERS = [
  "Create",
  "Receive",
  "Verify",
  "Approve",
  "Pay",
  "Reconcile",
  "View",
  "Configure",
  "Export",
] as const;

export type TaskMarker = (typeof TASK_MARKERS)[number];

export interface PermissionCatalogItemDto {
  id?: string;
  code: string;
  module: string;
  task_marker: TaskMarker;
  label: string;
  is_tenant_exclusive: boolean;
}

export interface RoleSummaryDto {
  id: string;
  code: string;
  name: string;
  is_built_in: boolean;
  base_built_in_code: string | null;
  member_count?: number;
  permissions?: PermissionCatalogItemDto[];
}

export interface RolesIndexResponseDto {
  can_create_custom_roles: boolean;
  subscription_tier: string;
  task_markers: TaskMarker[];
  permission_catalog: PermissionCatalogItemDto[];
  roles: RoleSummaryDto[];
}

export interface RoleConflictDto {
  pair: string[];
  severity: "BLOCK" | "WARNING";
  source: "ROLE_PAIR" | "TASK_MARKER";
  message: string;
}

export interface RoleEvaluationResultDto {
  sod_profile?: SodProfile;
  status: "CLEAN" | "WARNING" | "BLOCKED";
  has_blocking_conflict: boolean;
  conflicts: RoleConflictDto[];
  direct_staff_id_eligible?: boolean;
  requires_pos_pin?: boolean;
}

export interface QuotaSummaryDto {
  tier: string;
  active_business_units: number;
  max_business_units: number | null;
  remaining_business_units: number | null;
  active_branches: number;
  max_branches: number | null;
  remaining_branches: number | null;
  max_pos_devices_per_branch: number | null;
  allowed_unit_types: BusinessUnitType[];
  allowed_addons: string[];
  can_create_custom_roles: boolean;
  can_inter_unit_requisition: boolean;
  can_export_audit: boolean;
}

export interface BranchSummaryDto {
  id: string;
  business_unit_id: string;
  code: string;
  name: string;
  address?: string | null;
  phone_number?: string | null;
  timezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura" | string;
  tax_scheme: "NONE" | "PPN" | "PB1" | string;
  service_charge_rate?: string;
  is_tax_inclusive?: boolean;
  active_modules: string[];
  active_roles: string[];
  offline_sales_limit_hours?: number;
  status: "ACTIVE" | "ARCHIVED";
  member_count?: number;
}

export interface BusinessUnitSummaryDto {
  id: string;
  name: string;
  unit_type: BusinessUnitType;
  status: "ACTIVE" | "ARCHIVED";
  created_at?: string | null;
  branches: BranchSummaryDto[];
}

export interface UnitsIndexResponseDto {
  quotas: QuotaSummaryDto;
  business_units: BusinessUnitSummaryDto[];
}

export interface ActiveDeputySummaryDto {
  id: string;
  starts_at: string | null;
  ends_at: string | null;
  grant_payroll_final: boolean;
  grant_bank_settlement: boolean;
  delegator_name?: string | null;
}

export interface DeputyAssignmentListItemDto {
  id: string;
  status: "SCHEDULED" | "ACTIVE" | "REVOKED" | "EXPIRED";
  is_currently_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  grant_payroll_final: boolean;
  grant_bank_settlement: boolean;
  delegator_name: string | null;
  deputy: {
    id: string;
    full_name: string;
    email: string | null;
    branch_id: string | null;
    branch_name: string | null;
    roles: string[];
  } | null;
}

export interface WorkspaceContextDto {
  user: {
    id: string;
    tenant_id: string;
    branch_id: string | null;
    full_name: string;
    email: string | null;
    staff_id: string | null;
    username: string | null;
    is_mfa_enabled: boolean;
    is_tenant_admin: boolean;
    has_export_permission: boolean;
    has_online_pin: boolean;
    has_pos_pin: boolean;
    force_change_credentials: boolean;
    acting_as_bm_branch_id: string | null;
    context_version: number;
    roles: string[];
    permissions: string[];
    task_markers: TaskMarker[];
    branch: {
      id: string;
      business_unit_id: string;
      code: string;
      name: string;
      timezone: string;
      active_modules: string[];
    } | null;
  };
  deputy: ActiveDeputySummaryDto | null;
  tenant: {
    id: string;
    legal_name: string;
    display_name: string;
    slug: string;
    entity_type: EntityType;
    sod_profile: SodProfile;
    status: "TRIAL" | "ACTIVE" | "GRACE_PERIOD" | "SUSPENDED_READ_ONLY" | "HARD_SUSPENDED" | "ARCHIVED" | string;
    subscription_tier: "TRIAL" | "BASIC" | "BUSINESS" | "ENTERPRISE" | "CUSTOM" | string;
    default_timezone: string;
    onboarding_step: number;
    total_onboarding_steps: 6 | 7;
    onboarding_completed_at: string | null;
    trial_ends_at: string | null;
    trial_days_left: number | null;
    auditor_email: string | null;
    auditor_email_status: string;
    pin_cooling_ends_at: string | null;
    is_pin_cooling_active: boolean;
    has_sample_data: boolean;
    quotas: QuotaSummaryDto | null;
  } | null;
  organization: {
    business_units: BusinessUnitSummaryDto[];
    ddns: {
      can_branch_transfer: boolean;
      can_inter_unit_requisition: boolean;
      active_inventory_units_count: number;
      union_active_modules: string[];
    };
  };
  connection: string;
  is_support_session: boolean;
  support_staff_name: string | null;
}

export interface MemberSummaryDto {
  id: string;
  full_name: string;
  email: string | null;
  staff_id: string | null;
  username: string | null;
  phone_number: string | null;
  status: "INVITED" | "ACTIVE" | "DEACTIVATED";
  is_mfa_enabled: boolean;
  has_export_permission: boolean;
  has_pos_pin: boolean;
  force_change_credentials: boolean;
  context_version: number;
  branch: {
    id: string;
    code: string;
    name: string;
    timezone: string;
    business_unit_id: string;
    business_unit_name: string | null;
  } | null;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    is_built_in: boolean;
    base_built_in_code: string | null;
  }>;
  sod_evaluation: RoleEvaluationResultDto;
  has_open_pos_shift: boolean;
  has_open_cover_shift: boolean;
  open_shortage_claim_balance: string;
  active_deputy: ActiveDeputySummaryDto | null;
}

export interface MembersIndexResponseDto {
  sod_profile: SodProfile;
  members: MemberSummaryDto[];
}

export interface MemberCredentialSlipDto {
  tenant_slug: string;
  branch_name: string | null;
  full_name: string;
  staff_id: string | null;
  username: string | null;
  initial_password: string;
  initial_pos_pin: string | null;
  generated_at: string;
}

export interface MoveMemberPreviewDto {
  member: {
    id: string;
    full_name: string;
    origin_branch_id: string | null;
    origin_branch_name: string | null;
    roles: string[];
  };
  can_move: boolean;
  blockers: Array<{
    code: string;
    message: string;
  }>;
  reassignment_preview: {
    pending_submissions_count: number;
    reassigned_to: "TENANT_ADMIN" | "ORIGIN_BRANCH_MANAGER";
    is_sole_branch_manager: boolean;
    session_will_be_revoked: boolean;
  };
}

export interface MfaSetupPayloadDto {
  secret: string;
  otpauth_uri: string;
  recovery_codes: string[];
}

// ============================================================================
// Sprint 2B: Controls & SoD, Activity Log Streaming, Dashboard KPIs, & Approval Inbox
// ============================================================================

export interface ControlsApprovalRuleDto {
  id: string;
  transaction_type: string;
  manager_limit: number;
  hard_cap: number;
  recommended_hard_cap: number;
  branch_sla_business_days: number;
  ta_sla_business_days: number;
  updated_at: string | null;
}

export interface ControlsRoleConflictDto {
  user_id: string;
  full_name: string;
  branch_name: string | null;
  roles: string[];
  warnings: RoleConflictDto[];
  hard_blocks: RoleConflictDto[];
}

export interface ControlsOverviewDto {
  tenant: {
    id: string;
    entity_type: EntityType;
    sod_profile: SodProfile;
    subscription_tier: string;
    single_owner_override_enabled: boolean;
    is_pin_cooling_active: boolean;
    pin_cooling_ends_at: string | null;
    auditor_email: string | null;
    auditor_email_status: "UNREGISTERED" | "PENDING_VERIFICATION" | "VERIFIED" | "ROTATION_PENDING" | string;
    auditor_email_verified_at: string | null;
    auditor_pending_email: string | null;
    auditor_rotation_effective_at: string | null;
    auditor_rotation_matured: boolean;
  };
  capabilities: {
    can_view_sod_matrix: boolean;
    can_export_audit: boolean;
    can_downgrade_sod_profile: boolean;
    can_upgrade_sod_profile: boolean;
  };
  summary: {
    active_role_conflicts: number;
    pending_escalations: number;
    overdue_approvals: number;
    single_owner_overrides_7d: number;
    anomaly_events_7d: number;
  };
  role_conflicts: ControlsRoleConflictDto[];
  approval_rules: ControlsApprovalRuleDto[];
}

export interface ActivityLogEntryDto {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_code: string | null;
  actor_id: string | null;
  actor_name: string;
  actor_email: string | null;
  event_type: string;
  rule_code: string | null;
  target_type: string | null;
  target_id: string | null;
  audit_metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface ActivityLogPageDto {
  items: ActivityLogEntryDto[];
  next_cursor: string | null;
  has_more: boolean;
  can_export_audit: boolean;
  facets: {
    event_types: string[];
    rule_codes: string[];
  };
}

export interface ApprovalTimelineEntryDto {
  action: string;
  actor_id?: string | null;
  actor_name: string;
  role: string;
  tier_level?: number;
  rule_code?: string | null;
  notes?: string | null;
  settlement?: Record<string, unknown> | null;
  at: string;
}

export type ApprovalTabKey =
  | "needs_my_decision"
  | "payroll_final"
  | "pending"
  | "escalated"
  | "history"
  | "my_submissions";

export interface ApprovalItemDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  branch_code: string | null;
  branch_timezone: string;
  subject_type: string;
  subject_id: string;
  subject_reference: string | null;
  subject_summary: string | null;
  maker_user_id: string;
  maker_name: string;
  amount: number;
  tier_level: 1 | 2;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REQUEST_CHANGES" | "ESCALATED" | "CANCELLED";
  rule_code: string | null;
  resubmit_count: number;
  version: number;
  first_submitted_at: string | null;
  cumulative_age_hours: number;
  sla_due_at: string | null;
  sla_paused_at: string | null;
  is_overdue: boolean;
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  has_anomaly_flag: boolean;
  requires_single_owner_override: boolean;
  is_payroll_final: boolean;
  payroll_sub_batch: "REGULAR" | "EXECUTIVE" | "OWNER" | null;
  is_period_reopen: boolean;
  bulk_eligible: boolean;
  bulk_ineligible_reason: string | null;
  is_maker: boolean;
  can_approve: boolean;
  can_resubmit: boolean;
  timeline: ApprovalTimelineEntryDto[];
}

export interface ApprovalsIndexResponseDto {
  tab: ApprovalTabKey;
  counts: {
    needs_my_decision: number;
    payroll_final: number;
    pending: number;
    escalated: number;
    my_submissions: number;
  };
  subscription_read_only: boolean;
  can_access_payroll_final: boolean;
  is_deputy: boolean;
  items: ApprovalItemDto[];
}

export interface BulkApproveResultDto {
  approved_count: number;
  skipped_count: number;
  summary: string;
  approved_ids: string[];
  skipped: Array<{
    id: string;
    subject_reference?: string | null;
    reason: string;
    rule_code: string | null;
  }>;
}

export interface ExecutiveTaDashboardDto {
  view_mode: "EXECUTIVE_TA";
  analytics_connection: string;
  generated_at: string;
  kpis: {
    consolidated_sales_30d_gross: number;
    consolidated_sales_30d_net: number;
    escalation_queue_count: number;
    escalation_overdue_count: number;
    total_cash_bank_balance: number;
    active_sod_warnings_count: number;
    single_owner_overrides_7d: number;
    overdue_branches_count: number;
  };
  cash_by_branch: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    total_balance: number;
  }>;
  sod_warnings: Array<{
    type: string;
    user_name: string;
    branch_name: string | null;
    summary: string;
  }>;
  top_branches: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    revenue_30d: number;
  }>;
  sla_compliance_matrix: Array<{
    branch_id: string;
    branch_code: string;
    branch_name: string;
    total_items: number;
    overdue_items: number;
    on_time_approved: number;
    sla_compliance_pct: number;
  }>;
  escalation_telemetry: {
    threshold_per_day: number;
    daily_counts_last_3_business_days: Array<{ date: string; count: number }>;
    show_high_escalation_banner: boolean;
    recommendation: string | null;
  };
}

export interface BranchManagerDashboardDto {
  view_mode: "BRANCH_MANAGER";
  payroll_data_excluded: true;
  analytics_connection: string;
  generated_at: string;
  branch: {
    id: string;
    code: string;
    name: string;
    timezone: string;
  };
  kpis: {
    today_sales_gross: number;
    branch_pending_approvals: number;
    critical_stock_count: number;
    last_shift_cash_variance: number | null;
    last_shift_closed_at: string | null;
    pending_sales_orders: number;
    pos_failed_sync_count: number;
  };
  critical_stock_items: Array<{
    product_id: string;
    sku: string;
    name: string;
    on_hand_qty: number;
    min_reorder_level: number;
  }>;
}

export interface OperationalStaffDashboardDto {
  view_mode: "OPERATIONAL_STAFF";
  analytics_connection: string;
  generated_at: string;
  roles: string[];
  kpis: {
    my_active_submissions: number;
  };
  tasks: Array<{
    module: string;
    title: string;
    count: number;
    href: string;
  }>;
}

export type DashboardSummaryDto =
  | ExecutiveTaDashboardDto
  | BranchManagerDashboardDto
  | OperationalStaffDashboardDto;



