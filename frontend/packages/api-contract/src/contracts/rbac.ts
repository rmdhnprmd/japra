import type { SodProfile } from "./common";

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
  requires_signature?: boolean;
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
