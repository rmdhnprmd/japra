"use client";

import { Plus } from "lucide-react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { PeriodsPanel } from "@/components/erp/finance/periods-claims/PeriodsPanel";
import { ShortageClaimsPanel } from "@/components/erp/finance/periods-claims/ShortageClaimsPanel";
import { TaxAmendmentsPanel } from "@/components/erp/finance/periods-claims/TaxAmendmentsPanel";
import {
  usePeriodsAndClaimsWorkspace,
  type PeriodsAndClaimsTab,
} from "@/components/erp/finance/periods-claims/usePeriodsAndClaimsWorkspace";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import {
  ensureAccountingPeriod,
  lockAccountingPeriod,
  requestAccountingPeriodLock,
} from "@/lib/workspace/workspaceClient";

function PeriodsAndClaimsWorkspaceContent() {
  const ws = usePeriodsAndClaimsWorkspace();
  const { branchParam, feedback, redirectBanner, runAction } = ws;

  return (
    <ErpListWorkspaceShell<PeriodsAndClaimsTab>
      title="Accounting Periods, Tax Amendments & Shortage Claims"
      description="Enforce 0-override 3 Pre-Lock Guards, 48h Reopen Windows, Tax Amendment (SPT Pembetulan) filings, and Cashier Shortage Claim resolutions."
      headerActions={
        ws.canCreateTaxAmendment ? (
          <ErpLinkButton href="/finance/periods/tax-amendments/create">
            <Plus className="size-3.5" aria-hidden />
            <span>New Tax Amendment</span>
          </ErpLinkButton>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Periods, Tax Amendments, and Shortage Claims",
        activeKey: ws.tab,
        onChange: ws.setTab,
        items: [
          { key: "PERIODS", label: "Accounting Periods" },
          {
            key: "SPT",
            label: "Tax Amendments",
            count: ws.taxRecords.length,
          },
          {
            key: "CLAIMS",
            label: "Shortage Claims",
            count: ws.openClaimsCount,
          },
        ],
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading governance data..."
      className="space-y-6"
    >
      {ws.tab === "PERIODS" ? (
        <PeriodsPanel
          periods={ws.periods}
          canDirectLock={ws.canDirectLock}
          canRequestLock={ws.canRequestLock}
          canEnsure={ws.canEnsurePeriod}
          submitting={ws.submitting}
          onEnsurePeriod={(ym) =>
            runAction(
              () => ensureAccountingPeriod({ branch_id: branchParam, period_year_month: ym }),
              `Period ${ym} ready.`,
            )
          }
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
      ) : ws.tab === "SPT" ? (
        <TaxAmendmentsPanel
          records={ws.taxRecords}
          canCreate={ws.canCreateTaxAmendment}
        />
      ) : (
        <ShortageClaimsPanel claims={ws.claims} />
      )}
    </ErpListWorkspaceShell>
  );
}

export function PeriodsAndClaimsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading governance data...">
      <PeriodsAndClaimsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
