"use client";

import type {
  AccountingPeriodDto,
  CashBankAccountDto,
  EmployeeShortageClaimDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { PeriodsPanel } from "@/components/erp/finance/PeriodsPanel";
import { ShortageClaimsPanel } from "@/components/erp/finance/ShortageClaimsPanel";
import { TaxAmendmentsPanel } from "@/components/erp/finance/TaxAmendmentsPanel";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { canOperationalMutate, hasWorkspacePermission, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import type { ApiResponse } from "@/lib/apiClient";
import {
  createTaxAmendment,
  deductShortageClaimPayroll,
  ensureAccountingPeriod,
  fetchAccountingPeriods,
  fetchCashBankOverview,
  fetchShortageClaims,
  fetchTaxAmendments,
  fileTaxAmendment,
  lockAccountingPeriod,
  requestAccountingPeriodLock,
  requestAccountingPeriodReopen,
  requestShortageClaimWriteOff,
  settleShortageClaimCash,
} from "@/lib/workspace/workspaceClient";

export function PeriodsAndClaimsWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [tab, setTab] = useState<"PERIODS" | "SPT" | "CLAIMS">("PERIODS");
  const [periods, setPeriods] = useState<AccountingPeriodDto[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxAmendmentRecordDto[]>([]);
  const [claims, setClaims] = useState<EmployeeShortageClaimDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canLock = hasWorkspacePermission(context, "finance.period_lock");
  const canEnsurePeriod = canOperationalMutate(
    context,
    "finance.period_lock",
    "finance.journal_create",
    "approvals.approve_level1",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [pRes, tRes, cRes, cbRes] = await Promise.all([
        fetchAccountingPeriods(branchParam),
        fetchTaxAmendments(branchParam),
        fetchShortageClaims(branchParam),
        fetchCashBankOverview(branchParam),
      ]);
      if (!isCurrent()) return;
      if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
      else handleApiError(pRes.data, "Failed to load accounting periods.");
      if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
      if (cRes.ok && cRes.data) setClaims(cRes.data.data);
      if (cbRes.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function runAction<T>(
    fn: () => Promise<ApiResponse<T>>,
    okMsg: string | ((d: T | null) => string),
  ) {
    await runMutation(fn, {
      errorFallback: "Operation failed.",
      onSuccess: async (res) => {
        feedback.setNotice(typeof okMsg === "function" ? okMsg(res.data ?? null) : okMsg);
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Period Close, SPT & Claims"
        title="Accounting Periods, Tax Amendments & Shortage Claims"
        description="Enforce 0-override 3 Pre-Lock Guards, 48h Reopen Windows, SPT Pembetulan filings, and Cashier Shortage Claim resolutions."
      />
      <FinanceSubNav />
      <ErpTabBar
        ariaLabel="Periods, SPT, and shortage claims"
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: "PERIODS", label: "Accounting Periods" },
          { key: "SPT", label: "SPT Pembetulan" },
          {
            key: "CLAIMS",
            label: "Shortage Claims",
            count: claims.filter((c) => c.status !== "FULLY_SETTLED" && c.status !== "WRITTEN_OFF").length,
          },
        ]}
      />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <ErpStatusBox message="Loading governance data..." />
      ) : tab === "PERIODS" ? (
        <PeriodsPanel
          periods={periods}
          canLock={canLock}
          canEnsure={canEnsurePeriod}
          submitting={submitting}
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
      ) : tab === "SPT" ? (
        <TaxAmendmentsPanel
          records={taxRecords}
          submitting={submitting}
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
          claims={claims}
          accounts={accounts}
          submitting={submitting}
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
                `Deducted Rp ${d?.deducted_this_cycle ?? 0}; carry-forward Rp ${d?.carry_forward_balance ?? 0}.`,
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
    </div>
  );
}
