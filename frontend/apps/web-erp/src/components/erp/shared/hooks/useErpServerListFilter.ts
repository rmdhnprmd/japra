"use client";

import type { PaginationMetaDto } from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ErpButtonTabItem } from "../navigation/ErpTabBar";
import { useDebouncedValue } from "./useDebouncedValue";
import type { StatusLabelOption } from "./useErpListFilter";
import { useErpPagination } from "./useErpPagination";
import { useErpSort, type ErpSortDir } from "./useErpSort";

export interface UseErpServerListFilterOptions<TSort extends string = string> {
  branchKey?: string | null;
  debounceMs?: number;
  defaultPerPage?: number;
  defaultSortKey?: TSort | null;
  defaultSortDir?: ErpSortDir;
  defaultSortDirs?: Partial<Record<TSort, ErpSortDir>>;
}

/**
 * Shared server-side search, status tab, sorting, and offset pagination state for ERP list workspaces.
 * Changing search, status tab, sort, or branch automatically resets the active page to 1.
 */
export function useErpServerListFilter<
  TStatus extends string,
  TSort extends string = string,
>(
  statusLabels: ReadonlyArray<StatusLabelOption<TStatus>>,
  options?: UseErpServerListFilterOptions<TSort>,
) {
  const [search, setSearchState] = useState("");
  const [statusFilter, setStatusFilterState] = useState<TStatus>(statusLabels[0].key);
  const [paginationMeta, setPaginationMeta] = useState<PaginationMetaDto | null>(null);
  const [statusCounts, setStatusCounts] = useState<Record<string, number> | null>(null);

  const debouncedSearch = useDebouncedValue(search, options?.debounceMs ?? 300);
  const { page, perPage, setPage, setPerPage, resetPage } = useErpPagination({
    defaultPerPage: options?.defaultPerPage,
  });
  const { sortKey, sortDir, toggleSort } = useErpSort<TSort>({
    defaultKey: options?.defaultSortKey ?? null,
    defaultDir: options?.defaultSortDir ?? "desc",
    defaultDirs: options?.defaultSortDirs,
    onChange: resetPage,
  });

  const activeStatusFilter = useMemo<TStatus>(
    () => (statusLabels.some((tab) => tab.key === statusFilter) ? statusFilter : statusLabels[0].key),
    [statusFilter, statusLabels],
  );

  const setSearch = useCallback(
    (next: string) => {
      setSearchState(next);
      resetPage();
    },
    [resetPage],
  );

  const setStatusFilter = useCallback(
    (next: TStatus) => {
      setStatusFilterState(next);
      resetPage();
    },
    [resetPage],
  );

  const branchKey = options?.branchKey ?? null;
  useEffect(() => {
    resetPage();
  }, [branchKey, resetPage]);

  const statusTabs = useMemo<ErpButtonTabItem<TStatus>[]>(
    () =>
      statusLabels.map((tab) => ({
        key: tab.key,
        label: tab.label,
        count: statusCounts ? (statusCounts[tab.key] ?? 0) : undefined,
      })),
    [statusCounts, statusLabels],
  );

  const normalizedSearch = debouncedSearch.trim();

  return {
    search,
    debouncedSearch: normalizedSearch,
    setSearch,
    statusFilter: activeStatusFilter,
    setStatusFilter,
    statusTabs,
    page,
    perPage,
    setPage,
    setPerPage,
    resetPage,
    sortKey,
    sortDir,
    toggleSort,
    paginationMeta,
    setPaginationMeta,
    setStatusCounts,
    isFiltered: activeStatusFilter !== "ALL" || Boolean(normalizedSearch),
  };
}
