"use client";

import type { WorkspaceBillingOverviewDto } from "@japra/api-contract";
import { Building2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { BillingOverview } from "@/components/erp/billing/BillingOverview";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { fetchWorkspaceBillingOverview } from "@/lib/workspace/workspaceClient";

function WorkspaceBillingContent() {
  const searchParams = useSearchParams();
  const initialPlan = searchParams.get("plan");
  const initialCycle = searchParams.get("cycle");
  const checkoutStatus = searchParams.get("checkout_status");

  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError, setNotice, setErrorMessage } = feedback;
  const [billingOverview, setBillingOverview] = useState<WorkspaceBillingOverviewDto | null>(null);

  useEffect(() => {
    if (checkoutStatus === "success") {
      setNotice(
        "Payment submitted via Xendit. Subscription tier and module entitlements activate automatically once webhook confirmation settles.",
      );
    } else if (checkoutStatus === "failed") {
      setErrorMessage(
        "Xendit payment was cancelled or expired. You can retry checkout from the invoice list below.",
      );
    }
  }, [checkoutStatus, setErrorMessage, setNotice]);

  const loadBilling = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchWorkspaceBillingOverview();
      if (!isCurrent()) return;
      if (res.ok) {
        setBillingOverview(res.data);
      } else {
        handleApiError(res.data, "Failed to load workspace billing details.");
      }
    },
    [handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadBilling);

  if (!context || !context.tenant) return null;

  const { tenant, organization } = context;

  return (
    <div className="space-y-6">
      <ErpPageHeader
        icon="billing"
        showSearch
        title="Subscription, Usage & Billing"
        description="Monitor live workspace quotas, upgrade or renew via Xendit, and download SaaS invoices."
        actions={
          <div className="flex items-center gap-2">
            <ErpRefreshButton
              refreshing={loading}
              onClick={() => void reload()}
              label="Refresh"
              refreshedLabel="Refreshed"
              variant="surface"
              size="md"
              toastMessage="Billing overview refreshed"
              toastId="erp-billing-refresh"
            />
            <Link
              href="/workspace/units"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-ink/40 hover:bg-surface-2/60"
            >
              <Building2 className="size-3.5 text-muted" aria-hidden />
              Manage Units
            </Link>
          </div>
        }
      />

      <ErpPageSheet sheetClassName="space-y-6">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {tenant.status === "HARD_SUSPENDED" ? (
          <div className="flex items-start gap-3 rounded-2xl border border-danger-border bg-danger-soft p-5 text-xs text-danger-ink">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Account Hard Suspended</p>
              <p className="mt-1">
                Branch operations are paused. Complete your subscription payment via Xendit below to restore all branches
                automatically with zero data loss.
              </p>
            </div>
          </div>
        ) : null}

        <BillingOverview
          tenant={tenant}
          quotas={tenant.quotas}
          billingOverview={billingOverview}
          configuredUnitCount={organization.business_units.length}
          connection={context.connection}
          initialPlan={initialPlan}
          initialCycle={initialCycle}
          onBeforeAction={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onCheckoutSuccess={async (msg) => {
            feedback.setNotice(msg);
            await Promise.all([reload(), refreshContext()]);
          }}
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
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface-2/60 p-6 text-xs text-muted">
            Loading billing portal...
          </div>
        }
      >
        <WorkspaceBillingContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
