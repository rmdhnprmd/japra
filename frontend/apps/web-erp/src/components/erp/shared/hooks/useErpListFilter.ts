"use client";

import { useMemo, useState } from "react";
import type { ErpButtonTabItem } from "../navigation/ErpTabBar";

export interface StatusLabelOption<TStatus extends string> {
  key: TStatus;
  label: string;
}

interface UseErpListFilterOptions<TItem extends { status: string }, TStatus extends string> {
  matchesStatus?: (item: TItem, filter: TStatus) => boolean;
}

/**
 * Shared client-side search and status tab filter state for ERP list workspaces.
 */
export function useErpListFilter<TItem extends { status: string }, TStatus extends string>(
  items: TItem[],
  statusLabels: ReadonlyArray<StatusLabelOption<TStatus>>,
  matchesSearch: (item: TItem, normalizedQuery: string) => boolean,
  options?: UseErpListFilterOptions<TItem, TStatus>,
) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TStatus>(statusLabels[0].key);
  const customMatchesStatus = options?.matchesStatus;

  const activeStatusFilter = useMemo<TStatus>(
    () => (statusLabels.some((tab) => tab.key === statusFilter) ? statusFilter : statusLabels[0].key),
    [statusFilter, statusLabels],
  );

  const searchedItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => matchesSearch(item, query));
  }, [items, matchesSearch, search]);

  const statusTabs = useMemo<ErpButtonTabItem<TStatus>[]>(() => {
    if (customMatchesStatus) {
      return statusLabels.map((tab) => ({
        key: tab.key,
        label: tab.label,
        count:
          tab.key === "ALL"
            ? searchedItems.length
            : searchedItems.filter((item) => customMatchesStatus(item, tab.key)).length,
      }));
    }

    const counts = new Map<string, number>();
    for (const item of searchedItems) {
      counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
    }

    return statusLabels.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count: tab.key === "ALL" ? searchedItems.length : (counts.get(tab.key) ?? 0),
    }));
  }, [customMatchesStatus, searchedItems, statusLabels]);

  const filteredItems = useMemo(() => {
    if (activeStatusFilter === "ALL") return searchedItems;
    if (customMatchesStatus) {
      return searchedItems.filter((item) => customMatchesStatus(item, activeStatusFilter));
    }
    return searchedItems.filter((item) => item.status === activeStatusFilter);
  }, [activeStatusFilter, customMatchesStatus, searchedItems]);

  return {
    search,
    setSearch,
    statusFilter: activeStatusFilter,
    setStatusFilter,
    statusTabs,
    filteredItems,
    isFiltered: activeStatusFilter !== "ALL" || Boolean(search.trim()),
  };
}
