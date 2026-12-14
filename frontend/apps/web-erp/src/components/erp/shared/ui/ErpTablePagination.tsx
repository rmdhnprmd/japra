"use client";

import type { PaginationMetaDto } from "@japra/api-contract";
import { createContext, type ReactNode, useContext, useId, useMemo } from "react";
import { cn } from "@/lib/utils";
import { MAX_ERP_PAGE_SIZE, MIN_ERP_PAGE_SIZE } from "../hooks/useErpPagination";

export const DEFAULT_PAGINATION_ROW_OPTIONS = [7, 10, 20, 25, 50, 100] as const;

export interface ErpTablePaginationProps {
  pagination: PaginationMetaDto | null | undefined;
  onPageChange: (page: number) => void;
  onPerPageChange?: (perPage: number) => void;
  perPageOptions?: readonly number[];
  minPerPage?: number;
  maxPerPage?: number;
  itemLabel?: string;
  /**
   * - `embedded`: rendered flush at the bottom of an `ErpTableShell` card.
   * - `standalone`: rendered as its own rounded bar (e.g. below mobile cards).
   */
  variant?: "embedded" | "standalone";
  disabled?: boolean;
  className?: string;
}

const ErpAttachedPaginationContext = createContext<ErpTablePaginationProps | null>(null);

/**
 * Provides pagination props to a nested `ErpTableShell` so the table and its
 * pagination footer fuse into a single scrollable card automatically.
 */
export function ErpTablePaginationProvider({
  value,
  children,
}: {
  value?: ErpTablePaginationProps | null;
  children: ReactNode;
}) {
  return (
    <ErpAttachedPaginationContext.Provider value={value ?? null}>
      {children}
    </ErpAttachedPaginationContext.Provider>
  );
}

/** Reads pagination props provided by an enclosing `ErpTablePaginationProvider`. */
export function useErpAttachedPagination(): ErpTablePaginationProps | null {
  return useContext(ErpAttachedPaginationContext);
}

/**
 * Renders the context-attached pagination as a standalone bar (typically paired
 * with `className="lg:hidden"` for responsive card lists whose desktop view
 * embeds pagination inside `ErpTableShell`).
 */
export function ErpAttachedPagination({
  className,
  variant = "standalone",
}: {
  className?: string;
  variant?: "embedded" | "standalone";
}) {
  const attached = useErpAttachedPagination();
  if (!attached) {
    return null;
  }
  return (
    <ErpTablePagination
      {...attached}
      variant={variant}
      className={cn(attached.className, className)}
    />
  );
}

type PageToken = number | "ellipsis-left" | "ellipsis-right";

function buildPageTokens(currentPage: number, lastPage: number): PageToken[] {
  if (lastPage <= 5) {
    return Array.from({ length: lastPage }, (_, index) => index + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, "ellipsis-right", lastPage];
  }
  if (currentPage >= lastPage - 2) {
    return [1, "ellipsis-left", lastPage - 2, lastPage - 1, lastPage];
  }
  return [1, "ellipsis-left", currentPage - 1, currentPage, currentPage + 1, "ellipsis-right", lastPage];
}

function CaretLeftIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 8 10" aria-hidden className={cn("size-2.5 fill-current", className)}>
      <path d="M6.5 1.2L1.8 5l4.7 3.8V1.2z" />
    </svg>
  );
}

function CaretRightIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 8 10" aria-hidden className={cn("size-2.5 fill-current", className)}>
      <path d="M1.5 1.2L6.2 5 1.5 8.8V1.2z" />
    </svg>
  );
}

function CaretDownIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 6" aria-hidden className={cn("size-2.5 fill-current", className)}>
      <path d="M1 1l4 4 4-4H1z" />
    </svg>
  );
}

/**
 * Standardized ERP table pagination bar with left range summary, centered
 * compact page buttons, and a right-aligned rows-per-page dropdown.
 */
export function ErpTablePagination({
  pagination,
  onPageChange,
  onPerPageChange,
  perPageOptions = DEFAULT_PAGINATION_ROW_OPTIONS,
  minPerPage = MIN_ERP_PAGE_SIZE,
  maxPerPage = MAX_ERP_PAGE_SIZE,
  itemLabel,
  variant = "standalone",
  disabled = false,
  className,
}: ErpTablePaginationProps) {
  const selectId = useId();
  const safeMin = Math.max(1, Math.floor(minPerPage));
  const safeMax = Math.max(safeMin, Math.floor(maxPerPage));
  const activePerPage = pagination?.per_page;

  const resolvedOptions = useMemo(() => {
    const set = new Set<number>();
    for (const option of perPageOptions) {
      const n = Math.floor(option);
      if (Number.isFinite(n) && n >= safeMin && n <= safeMax) {
        set.add(n);
      }
    }
    if (activePerPage !== undefined && Number.isFinite(activePerPage)) {
      const clampedActive = Math.min(safeMax, Math.max(safeMin, Math.floor(activePerPage)));
      set.add(clampedActive);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [perPageOptions, safeMin, safeMax, activePerPage]);

  if (!pagination || pagination.total <= 0) {
    return null;
  }

  const {
    current_page: currentPage,
    last_page: lastPage,
    per_page: perPage,
    total,
    from,
    to,
  } = pagination;
  const rangeFrom = from ?? (currentPage - 1) * perPage + 1;
  const rangeTo = to ?? Math.min(currentPage * perPage, total);
  const canGoPrev = !disabled && currentPage > 1;
  const canGoNext = !disabled && currentPage < lastPage;
  const pageTokens = buildPageTokens(currentPage, lastPage);

  return (
    <nav
      aria-label="Table pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 text-xs text-muted sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center",
        variant === "embedded"
          ? "shrink-0 border-t border-line bg-[var(--erp-table-header-bg)]/85"
          : "rounded-2xl border border-line bg-[var(--erp-table-header-bg)]/70",
        className,
      )}
    >
      {/* Left: Range summary */}
      <p className="tabular-nums text-[12px] text-muted">
        Showing{" "}
        <span className="font-semibold text-ink">
          {rangeFrom.toLocaleString("en-US")}–{rangeTo.toLocaleString("en-US")}
        </span>{" "}
        of{" "}
        <span className="text-muted">
          {total.toLocaleString("en-US")}
          {itemLabel ? ` ${itemLabel}` : ""}
        </span>
      </p>

      {/* Center: Compact page numbers */}
      <div className="flex items-center justify-center gap-1">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink/75 transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
        >
          <CaretLeftIcon />
        </button>

        <span className="px-2 text-xs font-medium text-ink tabular-nums sm:hidden">
          {currentPage} / {lastPage}
        </span>

        <div className="hidden items-center gap-0.5 sm:flex">
          {pageTokens.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                disabled={disabled || token === currentPage}
                aria-current={token === currentPage ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  "inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-xs tabular-nums transition-colors",
                  token === currentPage
                    ? "bg-ink font-semibold text-surface shadow-xs"
                    : "font-medium text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40",
                )}
              >
                {token}
              </button>
            ) : (
              <span
                key={token}
                aria-hidden
                className="select-none px-1.5 text-xs tracking-widest text-muted/70"
              >
                ..
              </span>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={!canGoNext}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink/75 transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
        >
          <CaretRightIcon />
        </button>
      </div>

      {/* Right: Rows per page dropdown */}
      <div className="flex items-center justify-end">
        {onPerPageChange ? (
          <div className="inline-flex items-center gap-1.5">
            <label htmlFor={selectId} className="text-xs text-muted">
              Rows
            </label>
            <div className="relative inline-flex items-center">
              <select
                id={selectId}
                value={String(perPage)}
                disabled={disabled}
                aria-label="Rows per page"
                onChange={(event) => {
                  const next = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(next) && next !== perPage) {
                    onPerPageChange(next);
                  }
                }}
                className="h-7 cursor-pointer appearance-none rounded-lg bg-transparent py-0.5 pl-1.5 pr-5 text-xs font-semibold tabular-nums text-ink outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resolvedOptions.map((option) => (
                  <option
                    key={option}
                    value={String(option)}
                    className="bg-surface text-ink"
                  >
                    {option}
                  </option>
                ))}
              </select>
              <CaretDownIcon className="pointer-events-none absolute right-1.5 text-muted" />
            </div>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
