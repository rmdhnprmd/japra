"use client";

import type { DashboardSummaryDto } from "@japra/api-contract";
import { AlertTriangle, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState, useTransition } from "react";
import {
  buildDashboardWidgets,
  buildDefaultLayoutFromDefinitions,
} from "@/components/erp/dashboard/customizer/buildDashboardWidgets";
import { CustomizableBentoGrid } from "@/components/erp/dashboard/customizer/CustomizableBentoGrid";
import { DashboardCustomizeDrawer } from "@/components/erp/dashboard/customizer/DashboardCustomizeDrawer";
import {
  buildQuickAccessCatalog,
  resolveQuickAccessItems,
} from "@/components/erp/dashboard/customizer/quickAccessCatalog";
import { useDashboardPreferences } from "@/components/erp/dashboard/customizer/useDashboardPreferences";
import { DashboardHeaderActions } from "@/components/erp/dashboard/DashboardHeaderActions";
import { QuickModulesGrid } from "@/components/erp/dashboard/QuickModulesGrid";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpLinkTabBar, type ErpLinkTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { purgeOnboardingSampleData } from "@/lib/onboarding/onboardingClient";
import { fetchDashboardSummary } from "@/lib/workspace/workspaceClient";

const DASHBOARD_TABS: readonly ErpLinkTabItem[] = [
  { href: "/dashboard", label: "Overview", active: true },
];

export default function DashboardPage() {
  const { context, selectedScope: selectedBranchId, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { setBlockPayload, handleApiError, setErrorMessage } = feedback;

  const loadSummary = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchDashboardSummary(selectedBranchId);
      if (!isCurrent()) return;
      if (res.ok) setSummary(res.data);
      else handleApiError(res.data, "Failed to load dashboard summary.");
    },
    [selectedBranchId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadSummary);

  const handleTargetsUpdated = useCallback(() => {
    void reload();
  }, [reload]);

  const widgetDefinitions = useMemo(() => {
    if (!summary) return [];
    return buildDashboardWidgets(summary, { onTargetsUpdated: handleTargetsUpdated });
  }, [summary, handleTargetsUpdated]);

  const defaultLayout = useMemo(
    () => buildDefaultLayoutFromDefinitions(widgetDefinitions),
    [widgetDefinitions],
  );

  const handlePrefError = useCallback(
    (msg: string) => {
      setErrorMessage(msg);
    },
    [setErrorMessage],
  );

  const {
    preference,
    saveStatus,
    isResetting,
    reorderWidgets,
    resizeWidget,
    toggleWidgetVisibility,
    setQuickAccessEnabled,
    setQuickAccessItems,
    resetToDefault,
  } = useDashboardPreferences({
    tenantId: context?.tenant?.id,
    userId: context?.user.id,
    viewMode: summary?.view_mode,
    defaultLayout,
    onError: handlePrefError,
  });

  const quickAccessCatalog = useMemo(() => {
    if (!context) return [];
    return buildQuickAccessCatalog(context, selectedBranchId);
  }, [context, selectedBranchId]);

  const quickAccessPref = useMemo(
    () => preference?.quick_access ?? { enabled: true, items: null },
    [preference?.quick_access],
  );

  const resolvedQuickAccessItems = useMemo(
    () => resolveQuickAccessItems(quickAccessCatalog, quickAccessPref),
    [quickAccessCatalog, quickAccessPref],
  );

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
        showClock
        title={`Welcome, ${user.full_name}`}
        description={tenant?.legal_name}
        actions={
          <DashboardHeaderActions
            user={user}
            tenant={tenant}
            isPurging={isPending}
            onPurgeSampleData={handlePurgeSampleData}
            saveStatus={saveStatus}
          />
        }
      />

      <ErpLinkTabBar
        items={DASHBOARD_TABS}
        variant="folder"
        leadingHref={user.is_tenant_admin ? "/workspace/controls" : undefined}
        leadingLabel="Workspace controls"
        ariaLabel="Workspace views"
        trailing={
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="mb-2 inline-flex h-[34px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--erp-folder-pill-bg)] px-3.5 font-sans text-[12.5px] font-medium text-ink/75 transition-colors duration-150 hover:bg-[var(--erp-folder-pill-hover)] hover:text-ink sm:h-9 sm:gap-2 sm:px-4 sm:text-[13px]"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            <span>Customize</span>
          </button>
        }
      />

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {summary?.view_mode === "EXECUTIVE_TA" && summary.escalation_telemetry.show_high_escalation_banner ? (
          <ErpCallout
            tone="warning"
            size="banner"
            role="status"
            icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
            className="rounded-[20px] py-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">High Escalation Volume · 15+ daily for 3 business days</p>
                <p className="mt-0.5">{summary.escalation_telemetry.recommendation}</p>
              </div>
              <Link
                href="/workspace/controls"
                className="inline-flex min-h-8 items-center rounded-full bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
              >
                Adjust Manager Limit
              </Link>
            </div>
          </ErpCallout>
        ) : null}

        {loading || !summary ? (
          <div className="rounded-[20px] border border-line bg-surface p-6 text-xs text-muted">
            Loading dashboard...
          </div>
        ) : (
          <CustomizableBentoGrid
            definitions={widgetDefinitions}
            savedLayout={preference?.widgets_layout ?? null}
            onReorder={reorderWidgets}
            onResize={resizeWidget}
            onHideWidget={(widgetId) => toggleWidgetVisibility(widgetId, false)}
            onOpenCustomize={() => setCustomizeOpen(true)}
          />
        )}

        <QuickModulesGrid
          items={resolvedQuickAccessItems}
          enabled={quickAccessPref.enabled}
        />
      </ErpPageSheet>

      <DashboardCustomizeDrawer
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        definitions={widgetDefinitions}
        savedLayout={preference?.widgets_layout ?? null}
        quickAccessCatalog={quickAccessCatalog}
        quickAccessPref={quickAccessPref}
        saveStatus={saveStatus}
        isResetting={isResetting}
        onToggleWidget={toggleWidgetVisibility}
        onResizeWidget={resizeWidget}
        onSetQuickAccessEnabled={setQuickAccessEnabled}
        onSetQuickAccessItems={setQuickAccessItems}
        onResetToDefault={() => {
          void resetToDefault();
        }}
      />
    </div>
  );
}
