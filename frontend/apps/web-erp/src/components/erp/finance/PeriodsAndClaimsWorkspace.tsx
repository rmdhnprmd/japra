"use client";

import type {
  AccountingPeriodDto,
  CashBankAccountDto,
  EmployeeShortageClaimDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { PeriodsPanel } from "@/components/erp/finance/PeriodsPanel";
import { ShortageClaimsPanel } from "@/components/erp/finance/ShortageClaimsPanel";
import { TaxAmendmentsPanel } from "@/components/erp/finance/TaxAmendmentsPanel";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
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

  const [tab, setTab] = useState<"PERIODS" | "SPT" | "CLAIMS">("PERIODS");
  const [periods, setPeriods] = useState<AccountingPeriodDto[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxAmendmentRecordDto[]>([]);
  const [claims, setClaims] = useState<EmployeeShortageClaimDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const canLock = Boolean(
    context &&
    (context.user.is_tenant_admin || perms.includes("finance.period_lock")),
  );

  const loadData = useCallback(async () => {
    const [pRes, tRes, cRes, cbRes] = await Promise.all([
      fetchAccountingPeriods(branchParam),
      fetchTaxAmendments(branchParam),
      fetchShortageClaims(branchParam),
      fetchCashBankOverview(branchParam),
    ]);
    if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
    else handleApiError(pRes.data, "Failed to load accounting periods.");
    if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
    if (cRes.ok && cRes.data) setClaims(cRes.data.data);
    if (cbRes.ok && cbRes.data)
      setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAccountingPeriods(branchParam),
      fetchTaxAmendments(branchParam),
      fetchShortageClaims(branchParam),
      fetchCashBankOverview(branchParam),
    ]).then(([pRes, tRes, cRes, cbRes]) => {
      if (!active) return;
      if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
      else handleApiError(pRes.data, "Failed to load accounting periods.");
      if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
      if (cRes.ok && cRes.data) setClaims(cRes.data.data);
      if (cbRes.ok && cbRes.data)
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function runAction<T>(
    fn: () => Promise<{ ok: boolean; data: T | null }>,
    okMsg: string | ((d: T | null) => string),
  ) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await fn();
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Operation failed.");
      return;
    }
    feedback.setNotice(typeof okMsg === "function" ? okMsg(res.data) : okMsg);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Period Close, SPT & Claims"
        title="Accounting Periods, Tax Amendments & Shortage Claims"
        description="Enforce 0-override 3 Pre-Lock Guards, 48h Reopen Windows, SPT Pembetulan filings, and Cashier Shortage Claim resolutions."
      />
      <FinanceSubNav />
      <div className="flex flex-wrap gap-2">
        {(["PERIODS", "SPT", "CLAIMS"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${tab === key ? "bg-ink text-bg" : "border border-line bg-surface text-muted"}`}
          >
            {key === "PERIODS"
              ? "Accounting Periods"
              : key === "SPT"
                ? "SPT Pembetulan"
                : `Shortage Claims (${claims.filter((c) => c.status !== "FULLY_SETTLED" && c.status !== "WRITTEN_OFF").length})`}
          </button>
        ))}
      </div>
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading governance data...
        </div>
      ) : tab === "PERIODS" ? (
        <PeriodsPanel
          periods={periods}
          canLock={canLock}
          submitting={submitting}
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
              () =>
                settleShortageClaimCash(id, {
                  cash_bank_account_id: accountId,
                  amount,
                }),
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
