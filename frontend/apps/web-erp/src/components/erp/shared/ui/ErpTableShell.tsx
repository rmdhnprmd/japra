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
const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";
const MIN_VIEWPORT_FIT_HEIGHT_PX = 260;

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
  /**
   * Automatically fit the desktop scroll viewport height to the remaining space inside
   * `ErpAppShell` so outer page scrolling is avoided. Defaults to `true` when
   * `scrollable` is enabled and `maxHeightClassName` is omitted.
   */
  fitViewport?: boolean;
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
  fitViewport,
  children,
}: ErpTableShellProps) {
  const attachedPagination = useErpAttachedPagination();
  const resolvedPagination = pagination === undefined ? attachedPagination : pagination;
  const hasVisiblePagination = Boolean(
    resolvedPagination?.pagination && resolvedPagination.pagination.total > 0,
  );
  const isScrollable = scrollable ?? (Boolean(maxHeightClassName) || hasVisiblePagination);
  const resolvedMaxHeightClass = maxHeightClassName ?? DEFAULT_SCROLL_MAX_HEIGHT_CLASS;
  const shouldFitViewport = isScrollable && !isEmpty && (fitViewport ?? !maxHeightClassName);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const paginationWrapperRef = useRef<HTMLDivElement | null>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [viewportMaxHeightPx, setViewportMaxHeightPx] = useState<number | null>(null);
  const effectiveViewportMaxHeight = shouldFitViewport ? viewportMaxHeightPx : null;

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
      return;
    }
    const el = scrollRef.current;
    if (!el) return;

    const frameId = window.requestAnimationFrame(updateScrollCue);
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
      window.cancelAnimationFrame(frameId);
      el.removeEventListener("scroll", updateScrollCue);
      observer?.disconnect();
    };
  }, [isScrollable, isEmpty, updateScrollCue, children, effectiveViewportMaxHeight]);

  useEffect(() => {
    if (!shouldFitViewport) {
      return;
    }

    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    let rafId = 0;

    const measure = () => {
      rafId = 0;
      if (!mql.matches) {
        setViewportMaxHeightPx(null);
        return;
      }
      if (scrollEl.getClientRects().length === 0) {
        return;
      }

      const containerEl = scrollEl.closest<HTMLElement>("[data-erp-scroll-container]");
      const sheetEl = scrollEl.closest<HTMLElement>(".erp-page-sheet-main");
      const mainEl = scrollEl.closest<HTMLElement>("main");

      const containerTop = containerEl ? containerEl.getBoundingClientRect().top : 0;
      const containerClientHeight = containerEl ? containerEl.clientHeight : window.innerHeight;
      const containerScrollTop = containerEl ? containerEl.scrollTop : window.scrollY;
      const tableTopInContainer =
        scrollEl.getBoundingClientRect().top - containerTop + containerScrollTop;

      const paginationHeight =
        paginationWrapperRef.current?.getBoundingClientRect().height ?? 0;
      const sheetPaddingBottom = sheetEl
        ? Number.parseFloat(window.getComputedStyle(sheetEl).paddingBottom) || 0
        : 0;
      const mainPaddingBottom = mainEl
        ? Number.parseFloat(window.getComputedStyle(mainEl).paddingBottom) || 0
        : 0;
      const bottomPadding = sheetPaddingBottom + mainPaddingBottom;
      const cardBorderAllowance = 2;

      const available =
        containerClientHeight -
        tableTopInContainer -
        paginationHeight -
        bottomPadding -
        cardBorderAllowance;
      const nextHeight = Math.max(MIN_VIEWPORT_FIT_HEIGHT_PX, Math.floor(available));
      setViewportMaxHeightPx((prev) => (prev === nextHeight ? prev : nextHeight));
    };

    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(measure);
    };

    scheduleMeasure();
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    mql.addEventListener("change", scheduleMeasure);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(scheduleMeasure);
      const containerEl = scrollEl.closest<HTMLElement>("[data-erp-scroll-container]");
      const sheetEl = scrollEl.closest<HTMLElement>(".erp-page-sheet-main");
      const mainEl = scrollEl.closest<HTMLElement>("main");
      if (containerEl) observer.observe(containerEl);
      if (sheetEl) observer.observe(sheetEl);
      if (mainEl) observer.observe(mainEl);
      if (paginationWrapperRef.current) observer.observe(paginationWrapperRef.current);
    }

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleMeasure);
      mql.removeEventListener("change", scheduleMeasure);
      observer?.disconnect();
    };
  }, [shouldFitViewport, hasVisiblePagination]);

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
          style={
            effectiveViewportMaxHeight !== null
              ? { maxHeight: `${effectiveViewportMaxHeight}px` }
              : undefined
          }
          className={cn(
            isScrollable
              ? cn(
                  "overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                  effectiveViewportMaxHeight === null && resolvedMaxHeightClass,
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
        <div ref={paginationWrapperRef}>
          <ErpTablePagination {...resolvedPagination} variant="embedded" />
        </div>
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
