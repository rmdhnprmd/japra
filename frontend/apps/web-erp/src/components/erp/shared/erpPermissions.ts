import type { WorkspaceContextDto } from "@japra/api-contract";

/**
 * Checks operational mutation access while enforcing the Tenant Admin SoD/Trial rule:
 * non-trial Tenant Admins are view/governance-only on operational maker actions.
 */
export function canOperationalMutate(
  context: WorkspaceContextDto | null,
  ...requiredAnyPermissions: string[]
): boolean {
  if (!context) return false;
  if (context.user.is_tenant_admin && context.tenant?.status !== "TRIAL") {
    return false;
  }
  const perms = context.user.permissions;
  return requiredAnyPermissions.some((perm) => perms.includes(perm));
}

/**
 * Checks whether the current user has any of the listed permissions,
 * or holds Tenant Admin authority.
 */
export function hasWorkspacePermission(
  context: WorkspaceContextDto | null,
  ...requiredAnyPermissions: string[]
): boolean {
  if (!context) return false;
  if (context.user.is_tenant_admin) return true;
  const perms = context.user.permissions;
  return requiredAnyPermissions.some((perm) => perms.includes(perm));
}

/**
 * Converts sidebar scope ("ALL" | branchId) into optional API branch_id query param.
 */
export function resolveBranchParam(selectedScope: string): string | undefined {
  return selectedScope === "ALL" ? undefined : selectedScope;
}
