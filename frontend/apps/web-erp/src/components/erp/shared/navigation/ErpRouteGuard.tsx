"use client";

import { ArrowLeft, Building2, KeyRound, LayoutDashboard, Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpAlertScene } from "@/components/erp/shared/ui/ErpAlertScene";
import type {
  ErpAlertDetailItem,
  ErpAlertVariant,
} from "@/components/erp/shared/ui/ErpAlertScene.types";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import { hasAddonAccess, resolveOperationChildren } from "@/lib/workspace/ddnsNav";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface ErpRouteGuardProps {
  children: React.ReactNode;
  requireTenantAdmin?: boolean;
  requirePermissions?: readonly string[];
  requireOperationalMutation?: boolean;
  requireOperationSubItem?: {
    operationKey: string;
    subKey: string;
  };
  requireAddon?: string;
  deniedMessage?: string;
}

function formatRoleSummary(isTenantAdmin: boolean, roles: readonly string[]): string {
  if (roles.length > 0) return roles.map((role) => formatEnumLabel(role)).join(", ");
  return isTenantAdmin ? "Tenant Admin" : "Workspace Member";
}

function resolveScopeLabel(
  selectedScope: string,
  userBranchName: string | null | undefined,
  businessUnits: ReadonlyArray<{
    branches: ReadonlyArray<{ id: string; name: string }>;
  }>,
): string {
  if (selectedScope === "ALL") return "All Branches";
  for (const unit of businessUnits) {
    const found = unit.branches.find((b) => b.id === selectedScope);
    if (found) return found.name;
  }
  return userBranchName ?? "Assigned Branch";
}

function formatRequirementLabel(
  reason: ErpAlertVariant,
  requireAddon?: string,
  requireOperationSubItem?: { operationKey: string; subKey: string },
): string {
  if (reason === "tenant-admin") return "Tenant Admin or Co-Admin";
  if (reason === "sod-policy") return "Operational Role (SoD Separation)";
  if (reason === "module") {
    if (requireAddon) return `${requireAddon.toUpperCase()} Module Active`;
    if (requireOperationSubItem) {
      return `${requireOperationSubItem.operationKey.toUpperCase()} Module Active`;
    }
    return "Active ERP Module";
  }
  return "RBAC Permission Grant";
}

/**
 * Prevents unauthorized roles from mounting protected page content and firing 403 API requests.
 */
export function ErpRouteGuard({
  children,
  requireTenantAdmin = false,
  requirePermissions,
  requireOperationalMutation = false,
  requireOperationSubItem,
  requireAddon,
  deniedMessage,
}: ErpRouteGuardProps) {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();

  if (!context) {
    return null;
  }

  let denialReason: ErpAlertVariant | null = null;

  if (requireTenantAdmin && !context.user.is_tenant_admin) {
    denialReason = "tenant-admin";
  }

  if (!denialReason && requireOperationalMutation) {
    const isBlockedBySod =
      context.user.is_tenant_admin && context.tenant?.status !== "TRIAL";
    if (isBlockedBySod) {
      denialReason = "sod-policy";
    } else if (
      requirePermissions &&
      requirePermissions.length > 0 &&
      !canOperationalMutate(context, ...requirePermissions)
    ) {
      denialReason = "permission";
    }
  } else if (
    !denialReason &&
    requirePermissions &&
    requirePermissions.length > 0 &&
    !hasWorkspacePermission(context, ...requirePermissions)
  ) {
    denialReason = "permission";
  }

  if (!denialReason && requireOperationSubItem) {
    const visibleSubs = resolveOperationChildren(
      context,
      selectedScope,
      requireOperationSubItem.operationKey,
    );
    const hasSub = visibleSubs.some((sub) => sub.key === requireOperationSubItem.subKey);
    if (!hasSub) {
      denialReason = context.user.is_tenant_admin ? "module" : "permission";
    }
  }

  if (!denialReason && requireAddon) {
    if (!hasAddonAccess(context, selectedScope, requireAddon)) {
      denialReason = "module";
    }
  }

  if (denialReason) {
    const details: ErpAlertDetailItem[] = [
      {
        label: "Active Role",
        value: formatRoleSummary(context.user.is_tenant_admin, context.user.roles),
        mono: true,
        icon: Shield,
      },
      {
        label: "Workspace Scope",
        value: resolveScopeLabel(
          selectedScope,
          context.user.branch?.name,
          context.organization.business_units,
        ),
        icon: Building2,
      },
      {
        label: "Required Access",
        value: formatRequirementLabel(denialReason, requireAddon, requireOperationSubItem),
        icon: KeyRound,
      },
    ];

    return (
      <ErpAlertScene
        variant={denialReason}
        description={deniedMessage}
        details={details}
        actions={
          <>
            <ErpLinkButton
              href="/dashboard"
              variant="cta"
              size="md"
              rounded="xl"
              className="px-4"
            >
              <LayoutDashboard className="size-3.5" aria-hidden />
              <span>Back to Dashboard</span>
            </ErpLinkButton>
            <ErpButton
              type="button"
              variant="secondary"
              size="md"
              rounded="xl"
              onClick={() => router.back()}
              className="min-h-9 px-3.5"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>Go Back</span>
            </ErpButton>
          </>
        }
      />
    );
  }

  return <>{children}</>;
}
