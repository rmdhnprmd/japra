"use client";

import type {
  ApprovalDateRangePreset,
  ApprovalSortKey,
  ApprovalTabKey,
} from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import {
  type ApprovalInboxFilterKey,
  type ApprovalSortState,
  isApprovalDateFilterTab,
  parseApprovalTabParam,
  QUEUE_FILTER_OPTIONS,
  resolveAllowedApprovalTabs,
  resolveApprovalDefaultSort,
  resolveNextApprovalSort,
  STATUS_FILTER_OPTIONS,
  STATUS_FILTER_TABS,
} from "./approvalsInboxControls";

interface UseApprovalsInboxFiltersParams {
  selectedBranchId: string | null;
  defaultTab: ApprovalTabKey;
  isTa: boolean;
  isDeputy: boolean;
  hasPayrollFinalGrant: boolean;
  canViewBranchQueue: boolean;
}

export function useApprovalsInboxFilters({
  selectedBranchId,
  defaultTab,
  isTa,
  isDeputy,
  hasPayrollFinalGrant,
  canViewBranchQueue,
}: UseApprovalsInboxFiltersParams) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination();

  const allowedTabs = useMemo(
    () =>
      resolveAllowedApprovalTabs({
        isTa,
        isDeputy,
        hasPayrollFinalGrant,
        canViewBranchQueue,
      }),
    [isTa, isDeputy, hasPayrollFinalGrant, canViewBranchQueue],
  );

  const queryTabKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{ query: string; tab: ApprovalTabKey } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryTabKey
      ? tabOverride.tab
      : parseApprovalTabParam(searchParams.get("tab"), defaultTab, allowedTabs);

  const [search, setSearchState] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilterState, setStatusFilterState] = useState<ApprovalInboxFilterKey>("ALL");
  const [sortOverride, setSortOverride] = useState<ApprovalSortState | null>(null);
  const [datePresetState, setDatePresetState] = useState<ApprovalDateRangePreset>("ALL");

  const showDateFilter = isApprovalDateFilterTab(activeTab);
  const activeSort = useMemo<ApprovalSortState>(
    () => sortOverride ?? resolveApprovalDefaultSort(activeTab),
    [activeTab, sortOverride],
  );
  const activeDatePreset: ApprovalDateRangePreset = showDateFilter ? datePresetState : "ALL";

  const filterOptions = STATUS_FILTER_TABS.has(activeTab)
    ? STATUS_FILTER_OPTIONS
    : QUEUE_FILTER_OPTIONS;

  const activeStatusFilter = useMemo<ApprovalInboxFilterKey>(
    () => (filterOptions.some((tab) => tab.key === statusFilterState) ? statusFilterState : "ALL"),
    [filterOptions, statusFilterState],
  );

  const previousBranchRef = useRef(selectedBranchId);
  useEffect(() => {
    if (previousBranchRef.current !== selectedBranchId) {
      previousBranchRef.current = selectedBranchId;
      resetPage();
    }
  }, [selectedBranchId, resetPage]);

  const setSearch = useCallback(
    (nextSearch: string) => {
      setSearchState(nextSearch);
      resetPage();
    },
    [resetPage],
  );

  const setStatusFilter = useCallback(
    (nextFilter: ApprovalInboxFilterKey) => {
      setStatusFilterState(nextFilter);
      resetPage();
    },
    [resetPage],
  );

  const onToggleSort = useCallback(
    (column: ApprovalSortKey) => {
      setSortOverride((prev) =>
        resolveNextApprovalSort(prev ?? resolveApprovalDefaultSort(activeTab), column),
      );
      resetPage();
    },
    [activeTab, resetPage],
  );

  const setDatePreset = useCallback(
    (nextPreset: ApprovalDateRangePreset) => {
      setDatePresetState(nextPreset);
      resetPage();
    },
    [resetPage],
  );

  const selectTab = useCallback(
    (nextTab: ApprovalTabKey) => {
      setTabOverride({ query: queryTabKey, tab: nextTab });
      setStatusFilterState("ALL");
      setSortOverride(null);
      setDatePresetState("ALL");
      resetPage();
      router.replace(`/approvals?tab=${nextTab}`, { scroll: false });
    },
    [queryTabKey, resetPage, router],
  );

  return {
    activeTab,
    selectTab,
    page,
    perPage,
    setPage,
    setPerPage,
    search,
    setSearch,
    debouncedSearch,
    filterOptions,
    activeStatusFilter,
    setStatusFilter,
    sortOverride,
    activeSort,
    onToggleSort,
    showDateFilter,
    activeDatePreset,
    setDatePreset,
  };
}
