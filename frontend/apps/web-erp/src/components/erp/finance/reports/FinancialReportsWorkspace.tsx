"use client";

import type {
  BalanceSheetReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { FinancialReportDateFilterBar } from "@/components/erp/finance/reports/FinancialReportDateFilterBar";
import { TrialBalanceReportCard } from "@/components/erp/finance/reports/TrialBalanceReportCard";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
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
    <ErpStatCard
      label={label}
      value={<p className={`font-mono text-base font-bold ${valueClassName}`}>{value}</p>}
    />
  );
}

export function FinancialReportsWorkspace() {
  const { context, selectedScope, branchParam: scopedBranchParam, feedback } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [reportTab, setReportTab] = useState<"TB" | "PL" | "BS">("TB");
  const [scopeOverride, setScopeOverride] = useState<"CONTEXT" | "CONSOLIDATED">("CONTEXT");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [asOfDate, setAsOfDate] = useState("");
  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);

  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (context?.user.is_tenant_admin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : scopedBranchParam;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [tbRes, plRes, bsRes] = await Promise.all([
        fetchTrialBalance({
          branch_id: branchParam,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
        fetchProfitLoss({
          branch_id: branchParam,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
        fetchBalanceSheet({
          branch_id: branchParam,
          as_of_date: asOfDate || undefined,
        }),
      ]);
      if (!isCurrent()) return;
      if (tbRes.ok && tbRes.data) setTb(tbRes.data);
      else handleApiError(tbRes.data, "Failed to load Trial Balance.");
      if (plRes.ok && plRes.data) setPl(plRes.data);
      else handleApiError(plRes.data, "Failed to load Profit & Loss.");
      if (bsRes.ok && bsRes.data) setBs(bsRes.data);
      else handleApiError(bsRes.data, "Failed to load Balance Sheet.");
    },
    [asOfDate, branchParam, dateFrom, dateTo, handleApiError],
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
      beforeContent={
        <FinancialReportDateFilterBar
          mode={reportTab === "BS" ? "AS_OF" : "RANGE"}
          dateFrom={dateFrom}
          dateTo={dateTo}
          asOfDate={asOfDate}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
          onAsOfDateChange={setAsOfDate}
          onReset={() => {
            if (reportTab === "BS") setAsOfDate("");
            else {
              setDateFrom("");
              setDateTo("");
            }
          }}
        />
      }
      loading={loading}
      loadingMessage="Generating reports..."
      className="space-y-6"
    >
      {reportTab === "TB" && tb ? (
        <TrialBalanceReportCard report={tb} />
      ) : reportTab === "PL" && pl ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ReportSummaryTile label="Total Assets" value={formatIdr(bs.summary.total_assets)} />
          <ReportSummaryTile
            label="Total Liabilities"
            value={formatIdr(bs.summary.total_liabilities)}
          />
          <ReportSummaryTile
            label="Equity + Current Net Profit"
            value={formatIdr(bs.summary.total_equity + bs.summary.current_period_net_profit)}
          />
          <ErpStatCard
            label="Balance Sheet Equation"
            value={
              <ErpStatusBadge
                tone={bs.summary.is_balanced ? "mint" : "danger"}
                className="mt-1"
              >
                {bs.summary.is_balanced ? "BALANCED" : "UNBALANCED"}
              </ErpStatusBadge>
            }
          />
        </div>
      ) : null}
    </ErpListWorkspaceShell>
  );
}
