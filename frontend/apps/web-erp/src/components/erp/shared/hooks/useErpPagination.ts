"use client";

import type { PaginationMetaDto } from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import type { ErpTablePaginationProps } from "../ui/ErpTablePagination";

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

export interface ClientPaginationSlice<T> {
  pagedItems: T[];
  paginationMeta: PaginationMetaDto | null;
}

/**
 * Slices a client-side collection and derives a standard `PaginationMetaDto`.
 */
export function paginateClientItems<T>(
  items: readonly T[],
  page: number,
  perPage: number,
): ClientPaginationSlice<T> {
  const total = items.length;
  if (total === 0) {
    return { pagedItems: [], paginationMeta: null };
  }
  const safePerPage = Math.max(1, Math.floor(perPage));
  const lastPage = Math.max(1, Math.ceil(total / safePerPage));
  const currentPage = Math.min(Math.max(1, Math.floor(page)), lastPage);
  const offset = (currentPage - 1) * safePerPage;
  const pagedItems = items.slice(offset, offset + safePerPage);
  return {
    pagedItems,
    paginationMeta: {
      total,
      per_page: safePerPage,
      current_page: currentPage,
      last_page: lastPage,
      from: offset + 1,
      to: offset + pagedItems.length,
      has_more: currentPage < lastPage,
    },
  };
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

export interface UseErpClientPaginationOptions extends UseErpPaginationOptions {
  itemLabel?: string;
  perPageOptions?: readonly number[];
  disabled?: boolean;
}

/**
 * Combines `useErpPagination` with memoized client-side slicing and
 * ready-to-pass `ErpTablePaginationProps` for `ErpListWorkspaceShell`.
 */
export function useErpClientPagination<T>(
  items: readonly T[],
  options?: UseErpClientPaginationOptions,
) {
  const pagination = useErpPagination(options);
  const { page, perPage, setPage, setPerPage } = pagination;
  const itemLabel = options?.itemLabel;
  const perPageOptions = options?.perPageOptions;
  const disabled = options?.disabled;

  const { pagedItems, paginationMeta } = useMemo(
    () => paginateClientItems(items, page, perPage),
    [items, page, perPage],
  );

  const paginationProps = useMemo<ErpTablePaginationProps | undefined>(() => {
    if (!paginationMeta) return undefined;
    return {
      pagination: paginationMeta,
      onPageChange: setPage,
      onPerPageChange: setPerPage,
      perPageOptions,
      itemLabel,
      disabled,
    };
  }, [disabled, itemLabel, paginationMeta, perPageOptions, setPage, setPerPage]);

  return {
    pagedItems,
    paginationMeta,
    paginationProps,
    ...pagination,
  };
}
