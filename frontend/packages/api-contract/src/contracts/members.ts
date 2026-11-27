import type { SodProfile } from "./common";
import type { RoleEvaluationResultDto } from "./rbac";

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
  avatar_data_url?: string | null;
  requires_signature?: boolean;
  has_signature?: boolean;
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
