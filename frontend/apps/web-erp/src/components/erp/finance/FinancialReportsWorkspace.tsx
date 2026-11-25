"use client";

import type {
  BalanceSheetReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import { fetchBalanceSheet, fetchProfitLoss, fetchTrialBalance } from "@/lib/workspace/workspaceClient";

export function FinancialReportsWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [reportTab, setReportTab] = useState<"TB" | "PL" | "BS">("TB");
  const [scopeOverride, setScopeOverride] = useState<"CONTEXT" | "CONSOLIDATED">("CONTEXT");
  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);
  const [loading, setLoading] = useState(true);

  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (context?.user.is_tenant_admin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : selectedScope === "ALL" ? undefined : selectedScope;

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchTrialBalance({ branch_id: branchParam }),
      fetchProfitLoss({ branch_id: branchParam }),
      fetchBalanceSheet({ branch_id: branchParam }),
    ]).then(([tbRes, plRes, bsRes]) => {
      if (!active) return;
      if (tbRes.ok && tbRes.data) setTb(tbRes.data);
      else handleApiError(tbRes.data, "Failed to load Trial Balance.");
      if (plRes.ok && plRes.data) setPl(plRes.data);
      if (bsRes.ok && bsRes.data) setBs(bsRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="PSAK Financial Statements · pgsql_read"
        title="Financial Reports (Branch & Consolidated)"
        description="Trial Balance, Profit & Loss, and Balance Sheet with automatic elimination of inter-branch clearing accounts (1190/2190) in Consolidated view."
        actions={
          context?.user.is_tenant_admin ? (
            <select value={scopeOverride} onChange={(e) => setScopeOverride(e.target.value as "CONTEXT" | "CONSOLIDATED")} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink">
              <option value="CONTEXT">Current Workspace Scope</option>
              <option value="CONSOLIDATED">Read-Only Consolidated (All Branches)</option>
            </select>
          ) : null
        }
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      <div className="flex flex-wrap gap-2">
        {(["TB", "PL", "BS"] as const).map((key) => (
          <button key={key} type="button" onClick={() => setReportTab(key)} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${reportTab === key ? "bg-ink text-bg" : "border border-line bg-surface text-muted"}`}>
            {key === "TB" ? "Trial Balance" : key === "PL" ? "Profit & Loss" : "Balance Sheet"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Generating reports...</div>
      ) : reportTab === "TB" && tb ? (
        <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-semibold text-ink">{tb.branch_name} ({tb.view_scope})</span>
            <span className="font-mono text-muted">
              {tb.elimination_applied ? `Interbranch Eliminated (${tb.eliminated_interbranch_accounts.length})` : "Branch Scope"} · Balanced: {tb.totals.is_balanced ? "YES" : "NO"}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line font-mono text-[10.5px] uppercase text-muted">
              <tr><th className="py-2">Code</th><th className="py-2">Account</th><th className="py-2 text-right">Debit</th><th className="py-2 text-right">Credit</th></tr>
            </thead>
            <tbody className="divide-y divide-line font-mono text-[11px]">
              {tb.rows.map((r) => (
                <tr key={r.coa_id}>
                  <td className="py-2 text-accent">{r.code}</td>
                  <td className="py-2 font-sans text-ink">{r.name}</td>
                  <td className="py-2 text-right">{formatIdr(r.debit)}</td>
                  <td className="py-2 text-right">{formatIdr(r.credit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : reportTab === "PL" && pl ? (
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div><p className="text-[11px] text-muted">Revenue</p><p className="font-mono text-base font-bold text-ink">{formatIdr(pl.summary.total_revenue)}</p></div>
          <div><p className="text-[11px] text-muted">COGS</p><p className="font-mono text-base font-bold text-ink">{formatIdr(pl.summary.total_cogs)}</p></div>
          <div><p className="text-[11px] text-muted">Gross Profit</p><p className="font-mono text-base font-bold text-accent">{formatIdr(pl.summary.gross_profit)}</p></div>
          <div><p className="text-[11px] text-muted">Operating Expenses</p><p className="font-mono text-base font-bold text-ink">{formatIdr(pl.summary.total_expenses)}</p></div>
          <div><p className="text-[11px] text-muted">Net Profit</p><p className="font-mono text-base font-bold text-[var(--tint-ink-mint)]">{formatIdr(pl.summary.net_profit)}</p></div>
        </div>
      ) : reportTab === "BS" && bs ? (
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-[11px] text-muted">Total Assets</p><p className="font-mono text-base font-bold text-ink">{formatIdr(bs.summary.total_assets)}</p></div>
          <div><p className="text-[11px] text-muted">Total Liabilities</p><p className="font-mono text-base font-bold text-ink">{formatIdr(bs.summary.total_liabilities)}</p></div>
          <div><p className="text-[11px] text-muted">Equity + Current Net Profit</p><p className="font-mono text-base font-bold text-ink">{formatIdr(bs.summary.total_equity + bs.summary.current_period_net_profit)}</p></div>
          <div><p className="text-[11px] text-muted">Balance Sheet Equation</p><p className="font-mono text-base font-bold text-accent">{bs.summary.is_balanced ? "BALANCED" : "UNBALANCED"}</p></div>
        </div>
      ) : null}
    </div>
  );
}

