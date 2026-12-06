"use client";

import { useCallback, useState } from "react";

export type ErpSortDir = "asc" | "desc";

export interface UseErpSortOptions<TKey extends string> {
  defaultKey?: TKey | null;
  defaultDir?: ErpSortDir;
  /** Optional initial direction per column when switching to a different column. */
  defaultDirs?: Partial<Record<TKey, ErpSortDir>>;
  onChange?: () => void;
}

/**
 * Reusable sort column/direction state for ERP tables.
 * Clicking the active column flips asc <-> desc; clicking another column uses its default direction.
 */
export function useErpSort<TKey extends string = string>(
  options?: UseErpSortOptions<TKey>,
) {
  const [sortState, setSortState] = useState<{ key: TKey | null; dir: ErpSortDir }>({
    key: options?.defaultKey ?? null,
    dir: options?.defaultDir ?? "desc",
  });

  const defaultDirs = options?.defaultDirs;
  const fallbackDir = options?.defaultDir ?? "desc";
  const onChange = options?.onChange;

  const toggleSort = useCallback(
    (column: TKey) => {
      const nextDir: ErpSortDir =
        sortState.key === column
          ? sortState.dir === "asc"
            ? "desc"
            : "asc"
          : (defaultDirs?.[column] ?? fallbackDir);
      setSortState({ key: column, dir: nextDir });
      onChange?.();
    },
    [defaultDirs, fallbackDir, onChange, sortState],
  );

  return {
    sortKey: sortState.key,
    sortDir: sortState.dir,
    toggleSort,
  };
}
