"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ErpStatusBox } from "./ErpStatusBox";
import {
  ErpTablePagination,
  type ErpTablePaginationProps,
  useErpAttachedPagination,
} from "./ErpTablePagination";

const DEFAULT_SCROLL_MAX_HEIGHT_CLASS = "max-h-[min(64vh,36rem)]";

interface ErpTableShellProps {
  isEmpty?: boolean;
  emptyMessage?: string;
  minWidthClassName?: string;
  className?: string;
  head?: ReactNode;
  foot?: ReactNode;
  bodyClassName?: string;
  footClassName?: string;
  /**
   * Optional pagination footer embedded flush at the bottom of the table card.
   * When omitted, automatically inherits pagination from an enclosing
   * `ErpTablePaginationProvider` (such as `ErpListWorkspaceShell`).
   * Pass `null` to explicitly opt out of inherited pagination.
   */
  pagination?: ErpTablePaginationProps | null;
  /**
   * Enable internal vertical scrolling with a sticky table header and subtle bottom
   * fade when more rows exist below. Automatically enabled when pagination is attached
   * or `maxHeightClassName` is provided.
   */
  scrollable?: boolean;
  /** Tailwind max-height class for the internal scroll viewport (e.g. `max-h-[520px]`). */
  maxHeightClassName?: string;
  children: ReactNode;
}

/**
 * Standardized ERP data table container with consistent header typography,
 * empty state, optional internal vertical scroll + sticky header + bottom fade,
 * and integrated pinned pagination footer.
 */
export function ErpTableShell({
  isEmpty = false,
  emptyMessage = "No records found.",
  minWidthClassName,
  className,
  head,
  foot,
  bodyClassName = "divide-y divide-line",
  footClassName = "border-t border-line bg-bg/40 font-semibold",
  pagination,
  scrollable,
  maxHeightClassName,
  children,
}: ErpTableShellProps) {
  const attachedPagination = useErpAttachedPagination();
  const resolvedPagination = pagination === undefined ? attachedPagination : pagination;
  const hasVisiblePagination = Boolean(
    resolvedPagination?.pagination && resolvedPagination.pagination.total > 0,
  );
  const isScrollable = scrollable ?? (Boolean(maxHeightClassName) || hasVisiblePagination);
  const resolvedMaxHeightClass = maxHeightClassName ?? DEFAULT_SCROLL_MAX_HEIGHT_CLASS;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollCue = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollDown(false);
      return;
    }
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setCanScrollDown(remaining > 4);
  }, []);

  useEffect(() => {
    if (!isScrollable || isEmpty) {
      setCanScrollDown(false);
      return;
    }
    const el = scrollRef.current;
    if (!el) return;

    updateScrollCue();
    el.addEventListener("scroll", updateScrollCue, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollCue);
      observer.observe(el);
      const tableEl = el.firstElementChild;
      if (tableEl) {
        observer.observe(tableEl);
      }
    }

    return () => {
      el.removeEventListener("scroll", updateScrollCue);
      observer?.disconnect();
    };
  }, [isScrollable, isEmpty, updateScrollCue, children]);

  if (isEmpty) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-surface",
        className,
      )}
    >
      <div className="relative">
        <div
          ref={scrollRef}
          className={cn(
            isScrollable
              ? cn(
                  "overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                  resolvedMaxHeightClass,
                )
              : "overflow-x-auto",
          )}
        >
          <table className={cn("w-full text-left text-xs", minWidthClassName)}>
            {head ? (
              <thead
                className={cn(
                  "border-b border-line font-mono text-[10.5px] uppercase text-muted",
                  isScrollable
                    ? "sticky top-0 z-10 bg-[var(--erp-table-header-bg)] shadow-[inset_0_-1px_0_var(--border)]"
                    : "bg-[var(--erp-table-header-bg)]/60",
                )}
              >
                {head}
              </thead>
            ) : null}
            <tbody className={bodyClassName}>{children}</tbody>
            {foot ? <tfoot className={footClassName}>{foot}</tfoot> : null}
          </table>
        </div>

        {isScrollable && canScrollDown ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-10 bg-gradient-to-t from-surface via-surface/75 to-transparent"
          />
        ) : null}
      </div>

      {hasVisiblePagination && resolvedPagination ? (
        <ErpTablePagination {...resolvedPagination} variant="embedded" />
      ) : null}
    </div>
  );
}

interface ErpTableEmptyRowProps {
  colSpan: number;
  message: string;
}

/**
 * Centered table row placeholder for tables that preserve column headers during loading or empty states.
 */
export function ErpTableEmptyRow({ colSpan, message }: ErpTableEmptyRowProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-6 text-center text-muted">
        {message}
      </td>
    </tr>
  );
}
