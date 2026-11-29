"use client";

import type {
  BalanceSheetReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { TrialBalanceReportCard } from "@/components/erp/finance/TrialBalanceReportCard";
import { ErpSelect } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/useErpWorkspaceBootstrap";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  fetchBalanceSheet,
  fetchProfitLoss,
  fetchTrialBalance,
} from "@/lib/workspace/workspaceClient";

function ReportSummaryTile({
  label,
  value,
  valueClassName = "text-ink",
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`font-mono text-base font-bold ${valueClassName}`}>{value}</p>
    </div>
  );
}

export function FinancialReportsWorkspace() {
  const { context, selectedScope, branchParam: scopedBranchParam, feedback } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [reportTab, setReportTab] = useState<"TB" | "PL" | "BS">("TB");
  const [scopeOverride, setScopeOverride] = useState<"CONTEXT" | "CONSOLIDATED">("CONTEXT");
  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);

  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (context?.user.is_tenant_admin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : scopedBranchParam;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [tbRes, plRes, bsRes] = await Promise.all([
        fetchTrialBalance({ branch_id: branchParam }),
        fetchProfitLoss({ branch_id: branchParam }),
        fetchBalanceSheet({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (tbRes.ok && tbRes.data) setTb(tbRes.data);
      else handleApiError(tbRes.data, "Failed to load Trial Balance.");
      if (plRes.ok && plRes.data) setPl(plRes.data);
      if (bsRes.ok && bsRes.data) setBs(bsRes.data);
    },
    [branchParam, handleApiError],
  );

  const { loading } = useErpAsyncLoad(loadData);

  return (
    <ErpListWorkspaceShell<"TB" | "PL" | "BS">
      title="Financial Reports (Branch & Consolidated)"
      description="Trial Balance, Profit & Loss, and Balance Sheet with automatic elimination of inter-branch clearing accounts (1190/2190) in Consolidated view."
      headerActions={
        context?.user.is_tenant_admin ? (
          <ErpSelect
            aria-label="Report scope"
            noMargin
            value={scopeOverride}
            onChange={(e) => setScopeOverride(e.target.value as "CONTEXT" | "CONSOLIDATED")}
            className="w-auto bg-surface py-1.5"
          >
            <option value="CONTEXT">Current Workspace Scope</option>
            <option value="CONSOLIDATED">Read-Only Consolidated (All Branches)</option>
          </ErpSelect>
        ) : null
      }
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Financial statement views",
        activeKey: reportTab,
        onChange: setReportTab,
        items: [
          { key: "TB", label: "Trial Balance" },
          { key: "PL", label: "Profit & Loss" },
          { key: "BS", label: "Balance Sheet" },
        ],
      }}
      feedback={feedback}
      loading={loading}
      loadingMessage="Generating reports..."
      className="space-y-6"
    >
      {reportTab === "TB" && tb ? (
        <TrialBalanceReportCard report={tb} />
      ) : reportTab === "PL" && pl ? (
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-5">
          <ReportSummaryTile label="Revenue" value={formatIdr(pl.summary.total_revenue)} />
          <ReportSummaryTile label="COGS" value={formatIdr(pl.summary.total_cogs)} />
          <ReportSummaryTile
            label="Gross Profit"
            value={formatIdr(pl.summary.gross_profit)}
            valueClassName="text-accent"
          />
          <ReportSummaryTile
            label="Operating Expenses"
            value={formatIdr(pl.summary.total_expenses)}
          />
          <ReportSummaryTile
            label="Net Profit"
            value={formatIdr(pl.summary.net_profit)}
            valueClassName="text-[var(--tint-ink-mint)]"
          />
        </div>
      ) : reportTab === "BS" && bs ? (
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
          <ReportSummaryTile label="Total Assets" value={formatIdr(bs.summary.total_assets)} />
          <ReportSummaryTile
            label="Total Liabilities"
            value={formatIdr(bs.summary.total_liabilities)}
          />
          <ReportSummaryTile
            label="Equity + Current Net Profit"
            value={formatIdr(bs.summary.total_equity + bs.summary.current_period_net_profit)}
          />
          <ReportSummaryTile
            label="Balance Sheet Equation"
            value={bs.summary.is_balanced ? "BALANCED" : "UNBALANCED"}
            valueClassName="text-accent"
          />
        </div>
      ) : null}
    </ErpListWorkspaceShell>
  );
}
