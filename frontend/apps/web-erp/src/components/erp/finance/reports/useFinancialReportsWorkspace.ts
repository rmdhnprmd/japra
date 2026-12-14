"use client";

import type {
  BalanceSheetReportDto,
  CashFlowReportDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  type AsOfDatePreset,
  type DateRangePreset,
  isValidFilterDate,
  type ReportScopeMode,
  type ReportTab,
  resolveAsOfPreset,
  resolveDateRangePreset,
} from "@/components/erp/finance/reports/reportUtils";
import { useFinancialReportExports } from "@/components/erp/finance/reports/useFinancialReportExports";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { resolveScopeMeta } from "@/lib/workspace/ddnsNav";
import {
  fetchBalanceSheet,
  fetchCashFlow,
  fetchProfitLoss,
  fetchTrialBalance,
} from "@/lib/workspace/workspaceClient";

const FILTER_DEBOUNCE_MS = 350;

/**
 * State and data-fetching coordinator for the Financial Reports workspace
 * (Trial Balance, Profit & Loss, and Balance Sheet).
 */
export function useFinancialReportsWorkspace() {
  const { context, selectedScope, branchParam: scopedBranchParam, feedback } =
    useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

  const [reportTab, setReportTab] = useState<ReportTab>("TB");
  const [scopeOverride, setScopeOverride] = useState<ReportScopeMode>("CONTEXT");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [asOfDate, setAsOfDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedRange, setDebouncedRange] = useState({ dateFrom: "", dateTo: "" });
  const [debouncedAsOfDate, setDebouncedAsOfDate] = useState("");
  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);
  const [cf, setCf] = useState<CashFlowReportDto | null>(null);
  const [fetching, setFetching] = useState(true);

  const timezone = context
    ? resolveScopeMeta(context, selectedScope).timezone
    : "Asia/Jakarta";
  const isTenantAdmin = Boolean(context?.user.is_tenant_admin);
  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (isTenantAdmin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : scopedBranchParam;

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

  const activeDateFrom = reportTab === "BS" ? "" : debouncedRange.dateFrom;
  const activeDateTo = reportTab === "BS" ? "" : debouncedRange.dateTo;
  const activeAsOfDate = reportTab === "BS" ? debouncedAsOfDate : "";

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      setFetching(true);
      try {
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

        if (reportTab === "BS") {
          const res = await fetchBalanceSheet({
            branch_id: branchParam,
            as_of_date: activeAsOfDate || undefined,
          });
          if (!isCurrent()) return;
          if (res.ok && res.data) setBs(res.data);
          else handleApiError(res.data, "Failed to load Balance Sheet.");
          return;
        }

        const res = await fetchCashFlow({
          branch_id: branchParam,
          date_from: activeDateFrom || undefined,
          date_to: activeDateTo || undefined,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) setCf(res.data);
        else handleApiError(res.data, "Failed to load Cash Flow Statement.");
      } finally {
        if (isCurrent()) {
          setFetching(false);
        }
      }
    },
    [activeAsOfDate, activeDateFrom, activeDateTo, branchParam, handleApiError, reportTab],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const resetDates = useCallback(() => {
    if (reportTab === "BS") {
      setAsOfDate("");
      setDebouncedAsOfDate("");
    } else {
      setDateFrom("");
      setDateTo("");
      setDebouncedRange({ dateFrom: "", dateTo: "" });
    }
  }, [reportTab]);

  const applyRangePreset = useCallback(
    (preset: DateRangePreset) => {
      const next = resolveDateRangePreset(preset, timezone);
      setDateFrom(next.dateFrom);
      setDateTo(next.dateTo);
      setDebouncedRange(next);
    },
    [timezone],
  );

  const applyAsOfPreset = useCallback(
    (preset: AsOfDatePreset) => {
      const next = resolveAsOfPreset(preset, timezone);
      setAsOfDate(next);
      setDebouncedAsOfDate(next);
    },
    [timezone],
  );

  const activeReport =
    reportTab === "TB" ? tb : reportTab === "PL" ? pl : reportTab === "BS" ? bs : cf;
  const isInitialLoading = (loading || fetching) && activeReport === null;
  const isRefreshing = fetching && activeReport !== null;

  const exports = useFinancialReportExports({
    reportTab,
    branchParam,
    branchName: activeReport?.branch_name,
    isConsolidated,
    dateFrom,
    dateTo,
    asOfDate,
    setErrorMessage,
  });

  return {
    context,
    feedback,
    timezone,
    reportTab,
    setReportTab,
    scopeOverride,
    setScopeOverride,
    isTenantAdmin,
    isConsolidated,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    asOfDate,
    setAsOfDate,
    searchQuery,
    setSearchQuery,
    tb,
    pl,
    bs,
    cf,
    isInitialLoading,
    isRefreshing,
    ...exports,
    reload,
    resetDates,
    applyRangePreset,
    applyAsOfPreset,
  };
}
