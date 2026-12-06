"use client";

import { useCallback, useState } from "react";

export const DEFAULT_ERP_PAGE_SIZE = 20;
export const MIN_ERP_PAGE_SIZE = 1;
export const MAX_ERP_PAGE_SIZE = 100;
export const DEFAULT_ERP_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export interface UseErpPaginationOptions {
  defaultPage?: number;
  defaultPerPage?: number;
  minPerPage?: number;
  maxPerPage?: number;
}

/**
 * Shared pagination state hook for server-side or client-side ERP tables.
 * Changing page size automatically resets to page 1.
 */
export function useErpPagination(options?: UseErpPaginationOptions) {
  const minPerPage = Math.max(1, Math.floor(options?.minPerPage ?? MIN_ERP_PAGE_SIZE));
  const maxPerPage = Math.max(minPerPage, Math.floor(options?.maxPerPage ?? MAX_ERP_PAGE_SIZE));
  const defaultPage = Math.max(1, Math.floor(options?.defaultPage ?? 1));
  const defaultPerPage = Math.min(
    maxPerPage,
    Math.max(minPerPage, Math.floor(options?.defaultPerPage ?? DEFAULT_ERP_PAGE_SIZE)),
  );

  const [page, setPageState] = useState(defaultPage);
  const [perPage, setPerPageState] = useState(defaultPerPage);

  const setPage = useCallback((nextPage: number) => {
    setPageState(Math.max(1, Math.floor(nextPage)));
  }, []);

  const setPerPage = useCallback(
    (nextPerPage: number) => {
      const clamped = Math.min(maxPerPage, Math.max(minPerPage, Math.floor(nextPerPage)));
      setPerPageState(clamped);
      setPageState(1);
    },
    [minPerPage, maxPerPage],
  );

  const resetPage = useCallback(() => {
    setPageState(1);
  }, []);

  return {
    page,
    perPage,
    setPage,
    setPerPage,
    resetPage,
  };
}
