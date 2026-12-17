"use client";

import type {
  AccountLedgerReportDto,
  AgingReportDto,
  BalanceSheetReportDto,
  CashFlowReportDto,
  CoaAccountDto,
  ProfitAndLossReportDto,
  TrialBalanceReportDto,
} from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  type AsOfDatePreset,
  type DateRangePreset,
  isAsOfTab,
  isValidFilterDate,
  type ReportScopeMode,
  type ReportTab,
  resolveAsOfPreset,
  resolveDateRangePreset,
} from "@/components/erp/finance/reports/reportUtils";
import { useFinancialReportExports } from "@/components/erp/finance/reports/useFinancialReportExports";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { resolveScopeMeta } from "@/lib/workspace/ddnsNav";
import {
  fetchAccountLedger,
  fetchApAging,
  fetchArAging,
  fetchBalanceSheet,
  fetchCashFlow,
  fetchCoaAccounts,
  fetchProfitLoss,
  fetchTrialBalance,
} from "@/lib/workspace/workspaceClient";

const FILTER_DEBOUNCE_MS = 350;

function parseInitialTab(tabParam: string | null): ReportTab {
  if (
    tabParam === "TB" ||
    tabParam === "PL" ||
    tabParam === "BS" ||
    tabParam === "CF" ||
    tabParam === "GL" ||
    tabParam === "AR_AGING" ||
    tabParam === "AP_AGING"
  ) {
    return tabParam;
  }
  return "TB";
}

/**
 * State and data-fetching coordinator for the Financial Reports workspace
 * (Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, Account Ledger, AR Aging, AP Aging).
 */
export function useFinancialReportsWorkspace() {
  const searchParams = useSearchParams();
  const { context, selectedScope, branchParam: scopedBranchParam, feedback } =
    useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage } = feedback;

  const [reportTab, setReportTab] = useState<ReportTab>(() =>
    parseInitialTab(searchParams.get("tab")),
  );
  const [selectedCoaId, setSelectedCoaId] = useState<string>(
    () => searchParams.get("coa_id") ?? "",
  );
  const [coaAccounts, setCoaAccounts] = useState<CoaAccountDto[]>([]);
  const [scopeOverride, setScopeOverride] = useState<ReportScopeMode>("CONTEXT");
  const [dateFrom, setDateFromState] = useState("");
  const [dateTo, setDateToState] = useState("");
  const [asOfDate, setAsOfDateState] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dimensionFilter, setDimensionFilter] = useState({
    costCenterId: "",
    departmentId: "",
    projectId: "",
  });
  const [validRange, setValidRange] = useState({ dateFrom: "", dateTo: "" });
  const [instantRangeRef, setInstantRangeRef] = useState(validRange);
  const [validAsOf, setValidAsOf] = useState<{ value: string }>({ value: "" });
  const [instantAsOfRef, setInstantAsOfRef] = useState(validAsOf);

  const [tb, setTb] = useState<TrialBalanceReportDto | null>(null);
  const [pl, setPl] = useState<ProfitAndLossReportDto | null>(null);
  const [bs, setBs] = useState<BalanceSheetReportDto | null>(null);
  const [cf, setCf] = useState<CashFlowReportDto | null>(null);
  const [gl, setGl] = useState<AccountLedgerReportDto | null>(null);
  const [arAging, setArAging] = useState<AgingReportDto | null>(null);
  const [apAging, setApAging] = useState<AgingReportDto | null>(null);
  const [fetching, setFetching] = useState(true);

  const timezone = context
    ? resolveScopeMeta(context, selectedScope).timezone
    : "Asia/Jakarta";
  const isTenantAdmin = Boolean(context?.user.is_tenant_admin);
  const isConsolidated =
    scopeOverride === "CONSOLIDATED" || (isTenantAdmin && selectedScope === "ALL");
  const branchParam = isConsolidated ? undefined : scopedBranchParam;

  useEffect(() => {
    let active = true;
    void fetchCoaAccounts({ branch_id: branchParam }).then((res) => {
      if (active && res.ok && res.data) {
        setCoaAccounts(res.data.data);
        setSelectedCoaId((prev) => prev || res.data?.data[0]?.id || "");
      }
    });
    return () => {
      active = false;
    };
  }, [branchParam]);

  const setDateFrom = useCallback(
    (nextFrom: string) => {
      setDateFromState(nextFrom);
      if (isValidFilterDate(nextFrom) && isValidFilterDate(dateTo)) {
        setValidRange((prev) =>
          prev.dateFrom === nextFrom && prev.dateTo === dateTo
            ? prev
            : { dateFrom: nextFrom, dateTo },
        );
      }
    },
    [dateTo],
  );

  const setDateTo = useCallback(
    (nextTo: string) => {
      setDateToState(nextTo);
      if (isValidFilterDate(dateFrom) && isValidFilterDate(nextTo)) {
        setValidRange((prev) =>
          prev.dateFrom === dateFrom && prev.dateTo === nextTo
            ? prev
            : { dateFrom, dateTo: nextTo },
        );
      }
    },
    [dateFrom],
  );

  const setAsOfDate = useCallback((nextAsOf: string) => {
    setAsOfDateState(nextAsOf);
    if (isValidFilterDate(nextAsOf)) {
      setValidAsOf((prev) => (prev.value === nextAsOf ? prev : { value: nextAsOf }));
    }
  }, []);

  const debouncedRange = useDebouncedValue(validRange, FILTER_DEBOUNCE_MS);
  const debouncedAsOf = useDebouncedValue(validAsOf, FILTER_DEBOUNCE_MS);
  const effectiveRange = validRange === instantRangeRef ? validRange : debouncedRange;
  const effectiveAsOfDate =
    validAsOf === instantAsOfRef ? validAsOf.value : debouncedAsOf.value;

  const asOfMode = isAsOfTab(reportTab);
  const activeDateFrom = asOfMode ? "" : effectiveRange.dateFrom;
  const activeDateTo = asOfMode ? "" : effectiveRange.dateTo;
  const activeAsOfDate = asOfMode ? effectiveAsOfDate : "";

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
            cost_center_id: dimensionFilter.costCenterId || undefined,
            department_id: dimensionFilter.departmentId || undefined,
            project_id: dimensionFilter.projectId || undefined,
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
        if (reportTab === "CF") {
          const res = await fetchCashFlow({
            branch_id: branchParam,
            date_from: activeDateFrom || undefined,
            date_to: activeDateTo || undefined,
          });
          if (!isCurrent()) return;
          if (res.ok && res.data) setCf(res.data);
          else handleApiError(res.data, "Failed to load Cash Flow Statement.");
          return;
        }
        if (reportTab === "GL") {
          if (!selectedCoaId) {
            setGl(null);
            return;
          }
          const res = await fetchAccountLedger({
            coa_id: selectedCoaId,
            branch_id: branchParam,
            date_from: activeDateFrom || undefined,
            date_to: activeDateTo || undefined,
            cost_center_id: dimensionFilter.costCenterId || undefined,
            department_id: dimensionFilter.departmentId || undefined,
            project_id: dimensionFilter.projectId || undefined,
          });
          if (!isCurrent()) return;
          if (res.ok && res.data) setGl(res.data);
          else handleApiError(res.data, "Failed to load Account Ledger.");
          return;
        }
        if (reportTab === "AR_AGING") {
          const res = await fetchArAging({
            branch_id: branchParam,
            as_of_date: activeAsOfDate || undefined,
          });
          if (!isCurrent()) return;
          if (res.ok && res.data) setArAging(res.data);
          else handleApiError(res.data, "Failed to load AR Aging report.");
          return;
        }
        const res = await fetchApAging({
          branch_id: branchParam,
          as_of_date: activeAsOfDate || undefined,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) setApAging(res.data);
        else handleApiError(res.data, "Failed to load AP Aging report.");
      } finally {
        if (isCurrent()) {
          setFetching(false);
        }
      }
    },
    [
      activeAsOfDate,
      activeDateFrom,
      activeDateTo,
      branchParam,
      dimensionFilter.costCenterId,
      dimensionFilter.departmentId,
      dimensionFilter.projectId,
      handleApiError,
      reportTab,
      selectedCoaId,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const openAccountLedger = useCallback((coaId: string) => {
    setSelectedCoaId(coaId);
    setSearchQuery("");
    setReportTab("GL");
  }, []);

  const resetDates = useCallback(() => {
    if (isAsOfTab(reportTab)) {
      const next = { value: "" };
      setAsOfDateState("");
      setValidAsOf(next);
      setInstantAsOfRef(next);
    } else {
      const next = { dateFrom: "", dateTo: "" };
      setDateFromState("");
      setDateToState("");
      setValidRange(next);
      setInstantRangeRef(next);
    }
  }, [reportTab]);

  const applyRangePreset = useCallback(
    (preset: DateRangePreset) => {
      const next = resolveDateRangePreset(preset, timezone);
      setDateFromState(next.dateFrom);
      setDateToState(next.dateTo);
      setValidRange(next);
      setInstantRangeRef(next);
    },
    [timezone],
  );

  const applyAsOfPreset = useCallback(
    (preset: AsOfDatePreset) => {
      const nextValue = resolveAsOfPreset(preset, timezone);
      const next = { value: nextValue };
      setAsOfDateState(nextValue);
      setValidAsOf(next);
      setInstantAsOfRef(next);
    },
    [timezone],
  );

  const activeReport =
    reportTab === "TB"
      ? tb
      : reportTab === "PL"
        ? pl
        : reportTab === "BS"
          ? bs
          : reportTab === "CF"
            ? cf
            : reportTab === "GL"
              ? gl
              : reportTab === "AR_AGING"
                ? arAging
                : apAging;
  const isInitialLoading =
    (loading || fetching) && activeReport === null && !(reportTab === "GL" && !selectedCoaId);
  const isRefreshing = fetching && activeReport !== null;
  const selectedCoa = coaAccounts.find((c) => c.id === selectedCoaId);

  const exports = useFinancialReportExports({
    reportTab,
    branchParam,
    branchName: activeReport?.branch_name,
    isConsolidated,
    dateFrom,
    dateTo,
    asOfDate,
    selectedCoaId,
    selectedCoaCode: selectedCoa?.code,
    costCenterId: dimensionFilter.costCenterId,
    departmentId: dimensionFilter.departmentId,
    projectId: dimensionFilter.projectId,
    setErrorMessage,
  });

  return {
    context,
    feedback,
    timezone,
    reportTab,
    setReportTab,
    coaAccounts,
    selectedCoaId,
    setSelectedCoaId,
    openAccountLedger,
    dimensionFilter,
    setDimensionFilter,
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
    gl,
    arAging,
    apAging,
    isInitialLoading,
    isRefreshing,
    ...exports,
    reload,
    resetDates,
    applyRangePreset,
    applyAsOfPreset,
  };
}
