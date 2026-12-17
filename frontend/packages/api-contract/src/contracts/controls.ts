import type { EntityType, SodProfile } from "./common";
import type { RoleConflictDto } from "./rbac";

export interface ControlsApprovalRuleDto {
  id: string;
  transaction_type: string;
  manager_limit: number;
  hard_cap: number;
  recommended_hard_cap: number;
  branch_sla_business_days: number;
  ta_sla_business_days: number;
  governed_subject_types?: string[];
  scope_summary?: string;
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
