"use client";

import type { DashboardSummaryDto } from "@japra/api-contract";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState, useTransition } from "react";
import { BranchManagerDashboardView } from "@/components/erp/dashboard/BranchManagerDashboardView";
import { DashboardHeaderActions } from "@/components/erp/dashboard/DashboardHeaderActions";
import { ExecutiveDashboardView } from "@/components/erp/dashboard/executive/ExecutiveDashboardView";
import { OperationalDashboardView } from "@/components/erp/dashboard/OperationalDashboardView";
import { QuickModulesGrid } from "@/components/erp/dashboard/QuickModulesGrid";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpLinkTabBar, type ErpLinkTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { purgeOnboardingSampleData } from "@/lib/onboarding/onboardingClient";
import {
  buildDdnsNavigation,
  hasAddonAccess,
  isPosSupervisoryDeviceManager,
} from "@/lib/workspace/ddnsNav";
import { resolveQuickSlotRoutes } from "@/lib/workspace/nav/quickSlots";
import { fetchDashboardSummary } from "@/lib/workspace/workspaceClient";

export default function DashboardPage() {
  const { context, selectedScope: selectedBranchId, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [isPending, startTransition] = useTransition();
  const { setBlockPayload, handleApiError } = feedback;

  const loadSummary = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchDashboardSummary(selectedBranchId);
      if (!isCurrent()) return;
      if (res.ok) setSummary(res.data);
      else handleApiError(res.data, "Failed to load the dashboard summary.");
    },
    [selectedBranchId, handleApiError],
  );

  const { loading } = useErpAsyncLoad(loadSummary);

  const dockedTabs = useMemo<ErpLinkTabItem[]>(() => {
    if (!context) return [{ href: "/dashboard", label: "Overview", active: true }];
    if (context.user.is_tenant_admin) {
      return [
        { href: "/dashboard", label: "Overview", active: true },
        { href: "/approvals", label: "Approvals", active: false },
        { href: "/workspace/controls", label: "Controls", active: false },
      ];
    }
    const groups = buildDdnsNavigation(context, selectedBranchId);
    const extras = resolveQuickSlotRoutes(groups, 3).filter((slot) => slot.key !== "dashboard");
    return [
      { href: "/dashboard", label: "Overview", active: true },
      ...extras.slice(0, 2).map((slot) => ({ href: slot.href, label: slot.label, active: false })),
    ];
  }, [context, selectedBranchId]);

  if (!context) return null;

  const { user, tenant } = context;

  function handlePurgeSampleData() {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await purgeOnboardingSampleData();
      if (!res.ok) {
        feedback.handleApiError(res.data, "Failed to clear sample data.");
        return;
      }
      feedback.setNotice(`Cleared ${res.data.total_deleted_rows} sample rows.`);
      await refreshContext();
    });
  }

  return (
    <div>
      <ErpPageHeader
        icon="dashboard"
        showSearch
        showClock
        title={`Welcome, ${user.full_name}`}
        description={tenant?.legal_name}
        actions={
          <DashboardHeaderActions
            user={user}
            tenant={tenant}
            isPurging={isPending}
            onPurgeSampleData={handlePurgeSampleData}
          />
        }
      />

      <ErpLinkTabBar
        items={dockedTabs}
        variant="folder"
        leadingHref={user.is_tenant_admin ? "/workspace/controls" : undefined}
        leadingLabel="Workspace controls"
        ariaLabel="Workspace views"
      />

      <div className="space-y-5 pt-5 lg:pt-6">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {summary?.view_mode === "EXECUTIVE_TA" && summary.escalation_telemetry.show_high_escalation_banner ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-warning/45 bg-tint-peach px-4 py-3.5 text-xs text-[var(--tint-ink-peach)]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="font-semibold">High Escalation Volume (&gt; 15 items/day for 3 business days)</p>
                <p className="mt-0.5">{summary.escalation_telemetry.recommendation}</p>
              </div>
            </div>
            <Link
              href="/workspace/controls"
              className="inline-flex min-h-8 items-center rounded-full bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
            >
              Adjust Manager Limit
            </Link>
          </div>
        ) : null}

        {loading || !summary ? (
          <div className="rounded-[20px] border border-line bg-surface p-6 text-xs text-muted">
            Loading live KPIs &amp; analytics...
          </div>
        ) : summary.view_mode === "EXECUTIVE_TA" ? (
          <ExecutiveDashboardView summary={summary} />
        ) : summary.view_mode === "BRANCH_MANAGER" ? (
          <BranchManagerDashboardView summary={summary} />
        ) : (
          <OperationalDashboardView summary={summary} />
        )}

        <QuickModulesGrid
          isTenantAdmin={user.is_tenant_admin}
          canAccessApprovals={
            user.is_tenant_admin ||
            context.deputy !== null ||
            hasWorkspacePermission(context, "approvals.view", "approvals.approve_level1")
          }
          canAccessPos={hasAddonAccess(context, selectedBranchId, "POS")}
          canManagePosDevices={isPosSupervisoryDeviceManager(context, selectedBranchId)}
          posHref={isPosSupervisoryDeviceManager(context, selectedBranchId) ? "/pos" : "/pos?tab=orders"}
        />
      </div>
    </div>
  );
}
