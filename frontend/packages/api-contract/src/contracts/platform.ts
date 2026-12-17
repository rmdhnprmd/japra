export type PlatformRoleCode =
  | "SUPER_ADMIN"
  | "OPS_BILLING"
  | "COMPLIANCE_OFFICER"
  | "PLATFORM_SUPPORT"
  | "CONTENT_EDITOR";

export interface PlatformUserDto {
  id: string;
  full_name: string;
  email: string;
  platform_role: PlatformRoleCode;
  is_mfa_enabled: boolean;
  remaining_recovery_codes?: number;
  allowed_ips?: string[];
  status?: "ACTIVE" | "DEACTIVATED";
  created_at?: string;
}

export interface PlatformMfaSetupDto {
  email: string;
  full_name: string;
  platform_role: PlatformRoleCode;
  totp_secret: string;
  otpauth_uri: string;
  issuer_account: string;
  recovery_codes: string[];
  session_cookie_name: string;
  idle_timeout_minutes: number;
}

export interface PlatformRegenerateRecoveryCodesDto {
  status: "recovery_codes_regenerated";
  recovery_codes: string[];
  remaining_recovery_codes: number;
}

export interface PlatformMeResponseDto {
  platform_user: PlatformUserDto;
  session_cookie_name: string;
  idle_timeout_minutes: number;
}

export interface PlatformTenantEntitlementSummaryDto {
  module_code: string;
  source: string;
  expires_at: string | null;
}

export interface PlatformTenantDto {
  id: string;
  legal_name: string;
  display_name: string;
  slug: string;
  entity_type: string;
  sod_profile: string;
  subscription_tier: "TRIAL" | "BASIC" | "BUSINESS" | "ENTERPRISE" | "CUSTOM";
  status:
    | "TRIAL"
    | "ACTIVE"
    | "GRACE_PERIOD"
    | "SUSPENDED_READ_ONLY"
    | "HARD_SUSPENDED"
    | "ARCHIVED";
  branch_count: number;
  user_count: number;
  trial_ends_at: string | null;
  suspended_at: string | null;
  hard_suspended_at: string | null;
  purge_scheduled_at: string | null;
  contract_quota_overrides: Record<string, unknown>;
  enabled_modules: PlatformTenantEntitlementSummaryDto[];
  created_at: string;
}

export interface PlatformDemoLeadDto {
  id: string;
  full_name: string;
  work_email: string;
  company_name: string;
  phone_number: string | null;
  plan_interest: string | null;
  branch_count_range: string | null;
  notes: string | null;
  status:
    | "NEW"
    | "CONTACTED"
    | "QUALIFIED"
    | "SCHEDULED_DEMO"
    | "CONVERTED"
    | "ARCHIVED";
  assigned_to: string | null;
  follow_up_notes: string | null;
  created_at: string;
}

export interface PlatformRecoveryRequestDto {
  id: string;
  tenant_id: string;
  tenant_legal_name: string;
  tenant_slug: string;
  request_type: "SINGLE_OWNER_2FA_RESET" | "COLD_STORAGE_ARCHIVE_DOWNLOAD";
  requester_name: string;
  requester_email: string;
  target_user_id: string | null;
  ktp_verified: boolean;
  nib_verified: boolean;
  siup_verified: boolean;
  akta_verified: boolean;
  verification_notes: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  decided_by: string | null;
  decided_at: string | null;
  signed_download_expires_at: string | null;
  created_at: string;
}

export interface PlatformPlanDto {
  id: string;
  code: string;
  name: string;
  monthly_price_per_branch: number;
  max_branches: number | null;
  max_business_units: number | null;
  max_pos_devices_per_branch: number | null;
  included_modules: string[];
  is_active: boolean;
  updated_at?: string;
}

export interface PlatformSubscriptionInvoiceDto {
  id: string;
  tenant_id: string;
  tenant_legal_name: string;
  tenant_slug: string;
  plan_code: string;
  invoice_number: string;
  billing_period_start: string;
  billing_period_end: string;
  subtotal_amount: number;
  tax_ppn_amount: number;
  total_amount: number;
  efaktur_serial: string | null;
  status: "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "VOID";
  due_date: string;
  paid_at: string | null;
  notes: string | null;
}

export interface PlatformPurgeMonitorItemDto {
  tenant_id: string;
  legal_name: string;
  slug: string;
  subscription_tier: string;
  status: string;
  suspended_at: string | null;
  hard_suspended_at: string | null;
  purge_scheduled_at: string | null;
  cold_storage_archive_ref: string | null;
}

export interface PlatformModuleDto {
  id: string;
  code: string;
  name: string;
  category: "CORE_ADDON" | "INDUSTRY_CUSTOM";
  description: string | null;
  monthly_price: number;
  eligible_tiers: string[];
  is_active: boolean;
  updated_at?: string;
}

export interface PlatformPeriodReopenItemDto {
  id: string;
  tenant_id: string;
  tenant_legal_name: string;
  tenant_slug: string;
  branch_id: string;
  branch_name: string;
  period_year_month: string;
  status: string;
  reopen_count: number;
  compliance_clearance_status: string | null;
  compliance_clearance_notes: string | null;
  sla_business_days: number;
  updated_at: string;
}

export interface PlatformSupportSessionDto {
  id: string;
  tenant_id: string;
  tenant_legal_name: string;
  tenant_slug: string;
  platform_user_id: string;
  operator_name: string;
  operator_email: string;
  reason: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "ACTIVE" | "EXPIRED" | "REVOKED";
  requested_duration_minutes?: number;
  approval_expires_at?: string | null;
  approved_at: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  handoff_consumed_at?: string | null;
  session_expires_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface PlatformSupportHandoffDto {
  session_id: string;
  tenant_id: string;
  handoff_ticket: string;
  handoff_url: string;
  handoff_expires_at: string;
  session_expires_at: string;
  read_only_mode: string;
}

export interface PlatformPublicSiteSectionDto {
  id: string | null;
  section_key:
    | "hero_metrics"
    | "about_milestones"
    | "social_proof"
    | "footer_legal"
    | "seo_metadata";
  locale: string;
  status: "DRAFT" | "PUBLISHED";
  version: number;
  payload: Record<string, unknown>;
  draft_payload: Record<string, unknown>;
  published_at: string | null;
  updated_at: string | null;
}

export interface PlatformServerHealthDto {
  overall_status: "HEALTHY" | "DEGRADED";
  checked_at: string;
  components: Array<{ name: string; status: string; detail: string }>;
  external_status_page_url: string;
}

export interface PlatformAuditLogDto {
  id: string;
  action: string;
  actor_name: string;
  actor_email: string | null;
  target_tenant_id: string | null;
  target_type: string | null;
  target_id: string | null;
  audit_metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface PlatformHolidayDto {
  id: string;
  holiday_date: string;
  name: string;
  created_at?: string;
}

export interface PlatformQueueDepthDto {
  queue: string;
  pending_count: number;
  reserved_count: number;
  delayed_count: number;
  oldest_pending_at: string | null;
}

export interface PlatformFailedJobDto {
  id: number;
  uuid: string;
  connection: string;
  queue: string;
  job_name: string;
  exception_summary: string;
  failed_at: string;
}

export interface PlatformFailedWebhookDto {
  kind: "PAYMENT" | "CHANNEL";
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  external_shop_id: string | null;
  resolved_tenant_id: string | null;
  status: string;
  failure_reason: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface PlatformQueueOpsOverviewDto {
  checked_at: string;
  queue_driver: string;
  broadcast_driver: string;
  summary: {
    pending_jobs: number;
    failed_jobs_count: number;
    failed_payment_webhooks_count: number;
    failed_channel_webhooks_count: number;
    dead_letter_alert: boolean;
    backlog_alert: boolean;
    dead_letter_threshold: number;
    backlog_threshold: number;
  };
  queue_depths: PlatformQueueDepthDto[];
  failed_jobs: PlatformFailedJobDto[];
  failed_payment_webhooks: PlatformFailedWebhookDto[];
  failed_channel_webhooks: PlatformFailedWebhookDto[];
}

export interface PlatformQueueRetryResultDto {
  retried_count: number;
  skipped_missing_count: number;
  retried_uuids: string[];
  skipped_missing_uuids: string[];
}

export interface PlatformQueueForgetResultDto {
  deleted_count: number;
  deleted_uuids: string[];
}

export interface PlatformWebhookReplayResultDto {
  kind: "PAYMENT" | "CHANNEL";
  replayed_count: number;
  skipped_processed_count: number;
  missing_count: number;
  replayed_ids: string[];
  skipped_processed_ids: string[];
  missing_ids: string[];
}
