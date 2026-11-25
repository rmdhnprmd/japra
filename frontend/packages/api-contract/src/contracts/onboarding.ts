import type { BusinessUnitType, EntityType, SodProfile } from "./common";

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
