"use client";

import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { EnsurePeriodModal } from "@/components/erp/finance/periods-claims/EnsurePeriodModal";
import { PeriodsClaimsSummaryStrip } from "@/components/erp/finance/periods-claims/PeriodsClaimsSummaryStrip";
import { PERIODS_CLAIMS_ROUTES } from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { PeriodsPanel } from "@/components/erp/finance/periods-claims/PeriodsPanel";
import { ShortageClaimsPanel } from "@/components/erp/finance/periods-claims/ShortageClaimsPanel";
import { TaxAmendmentsPanel } from "@/components/erp/finance/periods-claims/TaxAmendmentsPanel";
import { YearEndClosingPanel } from "@/components/erp/finance/periods-claims/YearEndClosingPanel";
import {
  usePeriodsAndClaimsWorkspace,
  type PeriodsAndClaimsTab,
} from "@/components/erp/finance/periods-claims/usePeriodsAndClaimsWorkspace";
import {
  ErpButton,
  ErpCtaPillLink,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import {
  downloadShortageClaimsCsv,
  ensureAccountingPeriod,
  executeFiscalYearClosing,
  lockAccountingPeriod,
  requestAccountingPeriodLock,
  reverseFiscalYearClosing,
} from "@/lib/workspace/workspaceClient";

const LOADING_MESSAGE = "Loading periods and compliance data...";

function PeriodsAndClaimsWorkspaceContent() {
  const ws = usePeriodsAndClaimsWorkspace();
  const { branchParam, feedback, redirectBanner, runAction } = ws;
  const [ensureModalOpen, setEnsureModalOpen] = useState(false);
  const [exportingClaimsCsv, setExportingClaimsCsv] = useState(false);

  async function handleExportClaimsCsv() {
    setExportingClaimsCsv(true);
    feedback.setErrorMessage(null);
    try {
      const res = await downloadShortageClaimsCsv({
        branch_id: branchParam,
        status: ws.claimFilter.statusFilter !== "ALL" ? ws.claimFilter.statusFilter : undefined,
      });
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to export Shortage Claims CSV.");
      }
    } finally {
      setExportingClaimsCsv(false);
    }
  }

  const headerActions =
    ws.canEnsurePeriod || ws.canCreateTaxAmendment ? (
      <div className="flex flex-wrap items-center gap-2">
        {ws.canEnsurePeriod ? (
          <ErpButton
            type="button"
            variant="secondary"
            rounded="xl"
            className="min-h-9 bg-surface px-3.5"
            onClick={() => setEnsureModalOpen(true)}
          >
            <CalendarPlus className="size-3.5" aria-hidden />
            <span>Open Period</span>
          </ErpButton>
        ) : null}
        {ws.canCreateTaxAmendment ? (
          <ErpCtaPillLink href={PERIODS_CLAIMS_ROUTES.createTaxAmendment}>
            <span>New Tax Amendment</span>
          </ErpCtaPillLink>
        ) : null}
      </div>
    ) : undefined;

  return (
    <ErpListWorkspaceShell
      title="Periods & Compliance"
      description="Accounting period locks, post-lock tax amendments (SPT Pembetulan), and cashier shortage claim resolutions."
      headerActions={headerActions}
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={ws.loading}
      loadingMessage={LOADING_MESSAGE}
      overlays={
        ws.canEnsurePeriod ? (
          <EnsurePeriodModal
            open={ensureModalOpen}
            onClose={() => setEnsureModalOpen(false)}
            submitting={ws.submitting}
            onEnsurePeriod={(ym) =>
              runAction(
                () =>
                  ensureAccountingPeriod({
                    branch_id: branchParam,
                    period_year_month: ym,
                  }),
                `Period ${ym} ready.`,
              )
            }
          />
        ) : undefined
      }
    >
      <div className="space-y-10">
        <PeriodsClaimsSummaryStrip summary={ws.summary} />

        <div className="space-y-6">
          <ErpTabBar<PeriodsAndClaimsTab>
            ariaLabel="Periods, Tax Amendments, and Shortage Claims"
            activeKey={ws.tab}
            onChange={ws.setTab}
            actions={
              <ErpRefreshButton
                refreshing={ws.loading}
                onClick={() => void ws.reload()}
                ariaLabel="Refresh periods and compliance"
                rounded="xl"
                className="size-9 px-0"
              />
            }
            items={[
              {
                key: "PERIODS",
                label: "Accounting Periods",
                count: ws.periods.length,
              },
              {
                key: "YEAR_END",
                label: "Year-End Closing",
                count: ws.closings.length,
              },
              {
                key: "SPT",
                label: "Tax Amendments",
                count: ws.taxRecords.length,
              },
              {
                key: "CLAIMS",
                label: "Shortage Claims",
                count: ws.summary.openClaimsCount,
              },
            ]}
          />

          {ws.tab === "PERIODS" ? (
            <PeriodsPanel
              periods={ws.filteredPeriods}
              totalCount={ws.periods.length}
              canDirectLock={ws.canDirectLock}
              canRequestLock={ws.canRequestLock}
              canEnsure={ws.canEnsurePeriod}
              submitting={ws.submitting}
              filter={ws.periodFilter}
              onOpenEnsureModal={() => setEnsureModalOpen(true)}
              onLockPeriod={(id) =>
                runAction(
                  () => lockAccountingPeriod(id),
                  "Period LOCKED cleanly after passing all 3 Pre-Lock Guards.",
                )
              }
              onRequestLock={(id) =>
                runAction(
                  () => requestAccountingPeriodLock(id),
                  "Period Lock request submitted to Tenant Admin Approval Inbox.",
                )
              }
            />
          ) : ws.tab === "YEAR_END" ? (
            <YearEndClosingPanel
              branchParam={branchParam}
              closings={ws.closings}
              canManageClosing={ws.canManageYearEndClosing}
              submitting={ws.submitting}
              onExecuteClosing={(payload) =>
                runAction(
                  () => executeFiscalYearClosing(payload),
                  `Fiscal Year ${payload.fiscal_year} closed into Retained Earnings.`,
                )
              }
              onReverseClosing={(closingId, reason) =>
                runAction(
                  () => reverseFiscalYearClosing(closingId, { reason }),
                  "Fiscal year-end closing reversed cleanly.",
                )
              }
            />
          ) : ws.tab === "SPT" ? (
            <TaxAmendmentsPanel
              records={ws.filteredTaxRecords}
              totalCount={ws.taxRecords.length}
              canCreate={ws.canCreateTaxAmendment}
              filter={ws.taxFilter}
            />
          ) : (
            <ShortageClaimsPanel
              claims={ws.filteredClaims}
              totalCount={ws.claims.length}
              exportingCsv={exportingClaimsCsv}
              onExportCsv={() => void handleExportClaimsCsv()}
              filter={ws.claimFilter}
            />
          )}
        </div>
      </div>
    </ErpListWorkspaceShell>
  );
}

export function PeriodsAndClaimsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <PeriodsAndClaimsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
