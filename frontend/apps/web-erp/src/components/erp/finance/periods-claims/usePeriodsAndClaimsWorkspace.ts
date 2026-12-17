"use client";

import type {
  AccountingPeriodDto,
  EmployeeShortageClaimDto,
  FiscalYearClosingDto,
  TaxAmendmentRecordDto,
} from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  type ClaimStatusFilter,
  computePeriodsClaimsSummary,
  filterPeriods,
  filterShortageClaims,
  filterTaxAmendments,
  type PeriodStatusFilter,
  type TaxStatusFilter,
} from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type { ApiResponse } from "@/lib/apiClient";
import {
  fetchAccountingPeriods,
  fetchFiscalYearClosings,
  fetchShortageClaims,
  fetchTaxAmendments,
} from "@/lib/workspace/workspaceClient";

export type PeriodsAndClaimsTab = "PERIODS" | "YEAR_END" | "SPT" | "CLAIMS";

const REDIRECT_PARAM_KEYS = ["created_spt"] as const;

const buildPeriodsRedirectBanner = createCreatedRedirectBannerBuilder(
  (createdSpt) => `Tax Amendment draft ${createdSpt} recorded.`,
  "created_spt",
);

function resolveCleanHref(searchParams: URLSearchParams): string {
  const tab = searchParams.get("tab");
  if (tab === "PERIODS" || tab === "YEAR_END" || tab === "SPT" || tab === "CLAIMS") {
    return `/finance/periods?tab=${tab}`;
  }
  return "/finance/periods";
}

function parseInitialTab(tabParam: string | null): PeriodsAndClaimsTab {
  if (tabParam === "SPT" || tabParam === "CLAIMS" || tabParam === "PERIODS" || tabParam === "YEAR_END") {
    return tabParam;
  }
  return "PERIODS";
}

export function usePeriodsAndClaimsWorkspace() {
  const searchParams = useSearchParams();
  const { context, branchParam, feedback, redirectBanner, submitting, runMutation } =
    useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildPeriodsRedirectBanner,
        keysToStrip: REDIRECT_PARAM_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<PeriodsAndClaimsTab>(() =>
    parseInitialTab(searchParams.get("tab")),
  );
  const [periods, setPeriods] = useState<AccountingPeriodDto[]>([]);
  const [closings, setClosings] = useState<FiscalYearClosingDto[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxAmendmentRecordDto[]>([]);
  const [claims, setClaims] = useState<EmployeeShortageClaimDto[]>([]);

  const [periodSearch, setPeriodSearch] = useState("");
  const [periodStatusFilter, setPeriodStatusFilter] =
    useState<PeriodStatusFilter>("ALL");

  const [taxSearch, setTaxSearch] = useState("");
  const [taxStatusFilter, setTaxStatusFilter] = useState<TaxStatusFilter>("ALL");

  const [claimSearch, setClaimSearch] = useState("");
  const [claimStatusFilter, setClaimStatusFilter] =
    useState<ClaimStatusFilter>("ALL");

  const canDirectLock = canOperationalMutate(context, "finance.period_lock");
  const canRequestLock = canOperationalMutate(
    context,
    "finance.period_lock",
    "approvals.approve_level1",
  );
  const canEnsurePeriod = canOperationalMutate(
    context,
    "finance.period_lock",
    "finance.journal_create",
    "approvals.approve_level1",
  );
  const canCreateTaxAmendment = canOperationalMutate(
    context,
    "finance.reconcile_bank",
    "finance.journal_create",
  );
  const canManageYearEndClosing = canOperationalMutate(
    context,
    "finance.period_lock",
    "finance.journal_create",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [pRes, yRes, tRes, cRes] = await Promise.all([
        fetchAccountingPeriods(branchParam),
        fetchFiscalYearClosings(branchParam),
        fetchTaxAmendments(branchParam),
        fetchShortageClaims(branchParam),
      ]);
      if (!isCurrent()) return;
      if (pRes.ok && pRes.data) setPeriods(pRes.data.data);
      else handleApiError(pRes.data, "Failed to load accounting periods.");
      if (yRes.ok && yRes.data) setClosings(yRes.data.data);
      if (tRes.ok && tRes.data) setTaxRecords(tRes.data.data);
      if (cRes.ok && cRes.data) setClaims(cRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const runAction = useCallback(
    async <T,>(
      fn: () => Promise<ApiResponse<T>>,
      okMsg: string | ((d: T | null) => string),
    ): Promise<boolean> => {
      return runMutation(fn, {
        errorFallback: "Operation failed.",
        ...(typeof okMsg === "string" ? { successNotice: okMsg } : {}),
        onSuccess: async (res) => {
          if (typeof okMsg === "function") {
            feedback.setNotice(okMsg(res.data ?? null));
          }
          await reload();
        },
      });
    },
    [feedback, reload, runMutation],
  );

  const summary = useMemo(
    () => computePeriodsClaimsSummary(periods, taxRecords, claims),
    [periods, taxRecords, claims],
  );

  const filteredPeriods = useMemo(
    () => filterPeriods(periods, periodSearch, periodStatusFilter),
    [periods, periodSearch, periodStatusFilter],
  );

  const filteredTaxRecords = useMemo(
    () => filterTaxAmendments(taxRecords, taxSearch, taxStatusFilter),
    [taxRecords, taxSearch, taxStatusFilter],
  );

  const filteredClaims = useMemo(
    () => filterShortageClaims(claims, claimSearch, claimStatusFilter),
    [claims, claimSearch, claimStatusFilter],
  );

  const resetPeriodFilters = useCallback(() => {
    setPeriodSearch("");
    setPeriodStatusFilter("ALL");
  }, []);

  const resetTaxFilters = useCallback(() => {
    setTaxSearch("");
    setTaxStatusFilter("ALL");
  }, []);

  const resetClaimFilters = useCallback(() => {
    setClaimSearch("");
    setClaimStatusFilter("ALL");
  }, []);

  return {
    tab,
    setTab,
    branchParam,
    feedback,
    redirectBanner,
    loading,
    reload,
    submitting,
    summary,
    periods,
    closings,
    taxRecords,
    claims,
    filteredPeriods,
    filteredTaxRecords,
    filteredClaims,
    periodFilter: {
      search: periodSearch,
      statusFilter: periodStatusFilter,
      isFiltered: periodSearch.trim().length > 0 || periodStatusFilter !== "ALL",
      setSearch: setPeriodSearch,
      setStatusFilter: setPeriodStatusFilter,
      resetFilters: resetPeriodFilters,
    },
    taxFilter: {
      search: taxSearch,
      statusFilter: taxStatusFilter,
      isFiltered: taxSearch.trim().length > 0 || taxStatusFilter !== "ALL",
      setSearch: setTaxSearch,
      setStatusFilter: setTaxStatusFilter,
      resetFilters: resetTaxFilters,
    },
    claimFilter: {
      search: claimSearch,
      statusFilter: claimStatusFilter,
      isFiltered: claimSearch.trim().length > 0 || claimStatusFilter !== "ALL",
      setSearch: setClaimSearch,
      setStatusFilter: setClaimStatusFilter,
      resetFilters: resetClaimFilters,
    },
    canDirectLock,
    canRequestLock,
    canEnsurePeriod,
    canCreateTaxAmendment,
    canManageYearEndClosing,
    runAction,
  };
}
