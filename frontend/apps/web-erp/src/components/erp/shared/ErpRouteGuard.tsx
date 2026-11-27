"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { canOperationalMutate, hasWorkspacePermission } from "@/components/erp/shared/erpPermissions";
import { hasAddonAccess, resolveOperationChildren } from "@/lib/workspace/ddnsNav";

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
  const { context, selectedScope } = useWorkspaceContext();

  if (!context) {
    return null;
  }

  let allowed = true;
  if (requireTenantAdmin && !context.user.is_tenant_admin) {
    allowed = false;
  }
  if (allowed && requireOperationalMutation) {
    allowed =
      requirePermissions && requirePermissions.length > 0
        ? canOperationalMutate(context, ...requirePermissions)
        : !(context.user.is_tenant_admin && context.tenant?.status !== "TRIAL");
  } else if (
    allowed &&
    requirePermissions &&
    requirePermissions.length > 0 &&
    !hasWorkspacePermission(context, ...requirePermissions)
  ) {
    allowed = false;
  }
  if (allowed && requireOperationSubItem) {
    const visibleSubs = resolveOperationChildren(
      context,
      selectedScope,
      requireOperationSubItem.operationKey,
    );
    allowed = visibleSubs.some((sub) => sub.key === requireOperationSubItem.subKey);
  }
  if (allowed && requireAddon) {
    allowed = hasAddonAccess(context, selectedScope, requireAddon);
  }

  if (!allowed) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-xs text-muted">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Restricted by Role &amp; SoD Policy
              </h2>
              <p className="mt-1">
                {deniedMessage ??
                  "Your account lacks the role, RBAC permission, or active module required for this page."}
              </p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-3.5 text-xs font-medium text-ink hover:border-accent"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
