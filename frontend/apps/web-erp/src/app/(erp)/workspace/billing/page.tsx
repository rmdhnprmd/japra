"use client";

import { Building2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { BillingOverview } from "@/components/erp/billing/BillingOverview";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

function WorkspaceBillingContent() {
  const { context } = useWorkspaceContext();
  if (!context || !context.tenant) return null;

  const { tenant, organization } = context;

  return (
    <div className="space-y-6">
      <ErpPageHeader
        icon="billing"
        showSearch
        title="Subscription & Account Recovery"
        description="Active plan status, entity quotas, and account recovery when in Hard Suspended mode."
        actions={
          <Link
            href="/workspace/units"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-ink/40 hover:bg-surface-2/60"
          >
            <Building2 className="size-3.5 text-muted" aria-hidden />
            Manage Units
          </Link>
        }
      />

      <ErpPageSheet sheetClassName="space-y-6">
        {tenant.status === "HARD_SUSPENDED" ? (
          <div className="flex items-start gap-3 rounded-2xl border border-danger-border bg-danger-soft p-5 text-xs text-danger-ink">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Account Hard Suspended</p>
              <p className="mt-1">
                Branch operations are paused. Complete your subscription payment to restore all branches automatically
                with zero data loss.
              </p>
            </div>
          </div>
        ) : null}

        <BillingOverview
          tenant={tenant}
          quotas={tenant.quotas}
          configuredUnitCount={organization.business_units.length}
          connection={context.connection}
        />
      </ErpPageSheet>
    </div>
  );
}

export default function WorkspaceBillingPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Billing & Plan."
    >
      <WorkspaceBillingContent />
    </ErpRouteGuard>
  );
}
