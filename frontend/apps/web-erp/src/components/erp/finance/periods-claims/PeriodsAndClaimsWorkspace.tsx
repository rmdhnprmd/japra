"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { PeriodsPanel } from "@/components/erp/finance/periods-claims/PeriodsPanel";
import { ShortageClaimsPanel } from "@/components/erp/finance/periods-claims/ShortageClaimsPanel";
import { TaxAmendmentsPanel } from "@/components/erp/finance/periods-claims/TaxAmendmentsPanel";
import {
  usePeriodsAndClaimsWorkspace,
  type PeriodsAndClaimsTab,
} from "@/components/erp/finance/periods-claims/usePeriodsAndClaimsWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createTaxAmendment,
  deductShortageClaimPayroll,
  ensureAccountingPeriod,
  fileTaxAmendment,
  lockAccountingPeriod,
  requestAccountingPeriodLock,
  requestAccountingPeriodReopen,
  requestShortageClaimWriteOff,
  settleShortageClaimCash,
} from "@/lib/workspace/workspaceClient";

export function PeriodsAndClaimsWorkspace() {
  const ws = usePeriodsAndClaimsWorkspace();
  const { branchParam, feedback, runAction } = ws;

  return (
    <ErpListWorkspaceShell<PeriodsAndClaimsTab>
      title="Accounting Periods, Tax Amendments & Shortage Claims"
      description="Enforce 0-override 3 Pre-Lock Guards, 48h Reopen Windows, SPT Pembetulan filings, and Cashier Shortage Claim resolutions."
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Periods, SPT, and shortage claims",
        activeKey: ws.tab,
        onChange: ws.setTab,
        items: [
          { key: "PERIODS", label: "Accounting Periods" },
          { key: "SPT", label: "SPT Pembetulan" },
          {
            key: "CLAIMS",
            label: "Shortage Claims",
            count: ws.openClaimsCount,
          },
        ],
      }}
      feedback={feedback}
      loading={ws.loading}
      loadingMessage="Loading governance data..."
      className="space-y-6"
    >
      {ws.tab === "PERIODS" ? (
        <PeriodsPanel
          periods={ws.periods}
          canLock={ws.canLock}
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
          onRequestReopen={(id, reason) =>
            runAction(
              () => requestAccountingPeriodReopen(id, { reason }),
              (d) =>
                d?.compliance_clearance_required
                  ? "Reopen #3+ escalated to Platform Compliance SLA (PENDING_COMPLIANCE_CLEARANCE)."
                  : "48h Reopen request submitted to Tenant Admin Online PIN Approval Inbox.",
            )
          }
        />
      ) : ws.tab === "SPT" ? (
        <TaxAmendmentsPanel
          records={ws.taxRecords}
          submitting={ws.submitting}
          onCreate={(payload) =>
            runAction(
              () => createTaxAmendment({ ...payload, branch_id: branchParam }),
              "SPT Pembetulan draft recorded.",
            )
          }
          onFile={(id, bpe) =>
            runAction(
              () => fileTaxAmendment(id, { bpe_number: bpe }),
              "SPT Pembetulan marked FILED with BPE receipt.",
            )
          }
        />
      ) : (
        <ShortageClaimsPanel
          claims={ws.claims}
          accounts={ws.accounts}
          submitting={ws.submitting}
          onCashSettlement={(id, accountId, amount) =>
            runAction(
              () => settleShortageClaimCash(id, { cash_bank_account_id: accountId, amount }),
              "Cash settlement posted (Cash/Bank vs 1145).",
            )
          }
          onPayrollDeduction={(id, grossSalary, autoCap) =>
            runAction(
              () =>
                deductShortageClaimPayroll(id, {
                  monthly_gross_salary: grossSalary,
                  auto_cap: autoCap,
                }),
              (d) =>
                `Deducted ${formatIdr(d?.deducted_this_cycle ?? 0)}; carry-forward ${formatIdr(d?.carry_forward_balance ?? 0)}.`,
            )
          }
          onRequestWriteOff={(id, reason) =>
            runAction(
              () => requestShortageClaimWriteOff(id, { reason }),
              "Shortage claim write-off submitted to Tenant Admin Approval Inbox.",
            )
          }
        />
      )}
    </ErpListWorkspaceShell>
  );
}
