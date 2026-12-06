import type { ApprovalTabKey, WorkspaceContextDto } from "@japra/api-contract";

export interface ApprovalAccessProfile {
  isTa: boolean;
  isDeputy: boolean;
  isBm: boolean;
  hasApprovalsPerm: boolean;
  /** True for TA, active Deputy, Branch Manager, or any role granted approvals.view / approvals.approve_level1. */
  isApprover: boolean;
  /** Canonical workspace label shown in sidebar, breadcrumbs, and back links. */
  navLabel: "Approvals" | "My Submissions";
  /** Default tab key for the current user's role profile. */
  defaultTab: ApprovalTabKey;
  /** Default landing href for the approvals/submissions workspace. */
  defaultHref: string;
}

/**
 * Single source of truth for resolving whether the current workspace user acts as an
 * approver (TA, active Deputy, Branch Manager, or explicit approvals.* permission) or as
 * a maker tracking their own submissions.
 */
export function resolveApprovalAccess(
  ctx: WorkspaceContextDto | null,
): ApprovalAccessProfile {
  const isTa = Boolean(ctx?.user.is_tenant_admin);
  const isDeputy = Boolean(ctx?.deputy);
  const isBm = Boolean(
    ctx?.user.roles.some((r) => r.toUpperCase() === "BRANCH_MANAGER"),
  );
  const perms = ctx?.user.permissions ?? [];
  const hasApprovalsPerm =
    perms.includes("approvals.view") || perms.includes("approvals.approve_level1");
  const isApprover = isTa || isDeputy || isBm || hasApprovalsPerm;

  const defaultTab: ApprovalTabKey =
    isTa || isDeputy
      ? "needs_my_decision"
      : isBm || hasApprovalsPerm
        ? "pending"
        : "my_submissions";

  return {
    isTa,
    isDeputy,
    isBm,
    hasApprovalsPerm,
    isApprover,
    navLabel: isApprover ? "Approvals" : "My Submissions",
    defaultTab,
    defaultHref: `/approvals?tab=${defaultTab}`,
  };
}
