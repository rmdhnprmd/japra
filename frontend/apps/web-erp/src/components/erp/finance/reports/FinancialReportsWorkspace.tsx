"use client";

import type {
  BalanceSheetReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { BalanceSheetReportView } from "@/components/erp/finance/reports/BalanceSheetReportView";
import { FinancialReportDateFilterBar } from "@/components/erp/finance/reports/FinancialReportDateFilterBar";
import { ProfitAndLossReportView } from "@/components/erp/finance/reports/ProfitAndLossReportView";
import { TrialBalanceReportCard } from "@/components/erp/finance/reports/TrialBalanceReportCard";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchBalanceSheet,
  fetchProfitLoss,
  fetchTrialBalance,
} from "@/lib/workspace/workspaceClient";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_DEBOUNCE_MS = 350;

function isValidFilterDate(value: string): boolean {
  if (value === "") return true;
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  return year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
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
  const [debouncedRange, setDebouncedRange] = useState({ dateFrom: "", dateTo: "" });
  const [debouncedAsOfDate, setDebouncedAsOfDate] = useState("");
  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);

  useEffect(() => {
    if (!isValidFilterDate(dateFrom) || !isValidFilterDate(dateTo)) return;
    const timer = window.setTimeout(() => {
      setDebouncedRange((prev) =>
        prev.dateFrom === dateFrom && prev.dateTo === dateTo ? prev : { dateFrom, dateTo },
      );
    }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (!isValidFilterDate(asOfDate)) return;
    const timer = window.setTimeout(() => {
      setDebouncedAsOfDate((prev) => (prev === asOfDate ? prev : asOfDate));
    }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [asOfDate]);

  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (context?.user.is_tenant_admin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : scopedBranchParam;
  const activeDateFrom = reportTab === "BS" ? "" : debouncedRange.dateFrom;
  const activeDateTo = reportTab === "BS" ? "" : debouncedRange.dateTo;
  const activeAsOfDate = reportTab === "BS" ? debouncedAsOfDate : "";

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      if (reportTab === "TB") {
        const res = await fetchTrialBalance({
          branch_id: branchParam,
          date_from: activeDateFrom || undefined,
          date_to: activeDateTo || undefined,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) setTb(res.data);
        else handleApiError(res.data, "Failed to load Trial Balance.");
        return;
      }

      if (reportTab === "PL") {
        const res = await fetchProfitLoss({
          branch_id: branchParam,
          date_from: activeDateFrom || undefined,
          date_to: activeDateTo || undefined,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) setPl(res.data);
        else handleApiError(res.data, "Failed to load Profit & Loss.");
        return;
      }

      const res = await fetchBalanceSheet({
        branch_id: branchParam,
        as_of_date: activeAsOfDate || undefined,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) setBs(res.data);
      else handleApiError(res.data, "Failed to load Balance Sheet.");
    },
    [activeAsOfDate, activeDateFrom, activeDateTo, branchParam, handleApiError, reportTab],
  );

  const { loading } = useErpAsyncLoad(loadData);

  return (
    <ErpListWorkspaceShell<"TB" | "PL" | "BS">
      title="Financial Reports (Branch & Consolidated)"
      description="Trial Balance, Profit & Loss, and Balance Sheet with automatic elimination of inter-branch clearing accounts (1190/2190) in Consolidated view."
      headerActions={
        context?.user.is_tenant_admin ? (
          <ErpSelect
            id="report-scope"
            name="report_scope"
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
            if (reportTab === "BS") {
              setAsOfDate("");
              setDebouncedAsOfDate("");
            } else {
              setDateFrom("");
              setDateTo("");
              setDebouncedRange({ dateFrom: "", dateTo: "" });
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
        <ProfitAndLossReportView report={pl} />
      ) : reportTab === "BS" && bs ? (
        <BalanceSheetReportView report={bs} />
      ) : null}
    </ErpListWorkspaceShell>
  );
}
