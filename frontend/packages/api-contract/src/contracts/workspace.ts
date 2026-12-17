import type { EntityType, SodProfile } from "./common";
import type { ActiveDeputySummaryDto } from "./members";
import type { BusinessUnitSummaryDto, QuotaSummaryDto } from "./organization";
import type { TaskMarker } from "./rbac";

export interface QuickNavSlotPreferenceDto {
  key: string;
  icon: string;
}

export interface WorkspaceContextDto {
  user: {
    id: string;
    tenant_id: string;
    branch_id: string | null;
    full_name: string;
    email: string | null;
    phone_number?: string | null;
    staff_id: string | null;
    username: string | null;
    is_mfa_enabled: boolean;
    is_tenant_admin: boolean;
    has_export_permission: boolean;
    has_online_pin: boolean;
    has_pos_pin: boolean;
    has_avatar?: boolean;
    avatar_data_url?: string | null;
    avatar_updated_at?: string | null;
    requires_signature?: boolean;
    has_signature?: boolean;
    signature_data_url?: string | null;
    signature_updated_at?: string | null;
    quick_nav_slots?: QuickNavSlotPreferenceDto[] | null;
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
      address?: string | null;
      phone_number?: string | null;
      timezone: string;
      active_modules: string[];
    } | null;
  };
  deputy: ActiveDeputySummaryDto | null;
  tenant: {
    id: string;
    legal_name: string;
    display_name: string;
    logo_data_url?: string | null;
    logo_updated_at?: string | null;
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
      branch_has_hr_or_accountant?: boolean;
    };
  };
  connection: string;
  is_support_session: boolean;
  support_staff_name: string | null;
  support_session_expires_at?: string | null;
}

export interface TenantSupportSessionDto {
  id: string;
  tenant_id: string;
  platform_user_id: string;
  operator_name: string;
  operator_email: string;
  reason: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "ACTIVE" | "EXPIRED" | "REVOKED";
  requested_duration_minutes: number;
  approval_expires_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  handoff_consumed_at: string | null;
  session_expires_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface MfaStepUpCredentialPayload {
  current_password?: string;
  online_pin?: string;
}

export interface PasswordResetPayload {
  email: string;
  token: string;
  password: string;
  password_confirmation: string;
}
