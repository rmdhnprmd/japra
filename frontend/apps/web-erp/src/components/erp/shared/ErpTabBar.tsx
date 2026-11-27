"use client";

import Link from "next/link";
import { useCallback, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

export interface ErpButtonTabItem<T extends string = string> {
  key: T;
  label: string;
  count?: number;
  visible?: boolean;
}

export interface ErpLinkTabItem {
  href: string;
  label: string;
  active: boolean;
  count?: number;
}

interface PendingLinkSlide {
  groupKey: string;
  fromLeft: number;
  fromWidth: number;
  toHref: string;
  timestamp: number;
}

const LINK_SLIDE_TTL_MS = 4000;
let pendingLinkSlide: PendingLinkSlide | null = null;

const TAB_BAR_CONTAINER_CLASS =
  "group/tabbar relative flex min-h-9 items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const TAB_BAR_TRACK_SHADOW = "shadow-[inset_0_-1px_0_0_var(--border)]";

const TAB_INDICATOR_CLASS =
  "pointer-events-none absolute bottom-0 left-0 h-[2px] bg-ink opacity-0 will-change-[transform,width] motion-safe:transition-[transform,width] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function measureActiveTab(container: HTMLElement): { left: number; width: number } | null {
  const activeEl = container.querySelector<HTMLElement>("[data-tab-active='true']");
  if (!activeEl) return null;
  return {
    left: activeEl.offsetLeft,
    width: activeEl.offsetWidth,
  };
}

function applyIndicatorRect(
  indicator: HTMLElement,
  rect: { left: number; width: number } | null,
  immediate: boolean,
): number | null {
  if (!rect) {
    indicator.style.opacity = "0";
    indicator.style.width = "0px";
    return null;
  }

  indicator.style.transition = immediate ? "none" : "";
  indicator.style.transform = `translateX(${rect.left}px)`;
  indicator.style.width = `${rect.width}px`;
  indicator.style.opacity = "1";

  if (!immediate) return null;

  return window.requestAnimationFrame(() => {
    indicator.style.transition = "";
  });
}

function useSlidingTabIndicator(
  containerRef: RefObject<HTMLElement | null>,
  indicatorRef: RefObject<HTMLSpanElement | null>,
  activeIdentity: string | null,
  structureSignature: string,
  linkGroupKey?: string,
) {
  const initializedRef = useRef(false);
  const currentRectRef = useRef<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const targetRect = measureActiveTab(container);
    currentRectRef.current = targetRect;
    container.dataset.indicatorReady = "true";

    let raf1: number | null = null;
    let raf2: number | null = null;

    const isInitialMount = !initializedRef.current;
    initializedRef.current = true;

    if (
      isInitialMount &&
      linkGroupKey &&
      activeIdentity &&
      pendingLinkSlide &&
      pendingLinkSlide.groupKey === linkGroupKey &&
      pendingLinkSlide.toHref === activeIdentity &&
      Date.now() - pendingLinkSlide.timestamp < LINK_SLIDE_TTL_MS &&
      !prefersReducedMotion() &&
      targetRect
    ) {
      const { fromLeft, fromWidth } = pendingLinkSlide;
      pendingLinkSlide = null;
      indicator.style.transition = "none";
      indicator.style.transform = `translateX(${fromLeft}px)`;
      indicator.style.width = `${fromWidth}px`;
      indicator.style.opacity = "1";
      raf1 = window.requestAnimationFrame(() => {
        indicator.style.transition = "";
        raf2 = window.requestAnimationFrame(() => {
          applyIndicatorRect(indicator, targetRect, false);
        });
      });
    } else {
      if (linkGroupKey && pendingLinkSlide?.groupKey === linkGroupKey) {
        pendingLinkSlide = null;
      }
      raf1 = applyIndicatorRect(indicator, targetRect, isInitialMount);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
    };
  }, [containerRef, indicatorRef, activeIdentity, structureSignature, linkGroupKey]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator || typeof ResizeObserver === "undefined") return;

    let rafId: number | null = null;
    const syncWithoutAnimation = () => {
      const rect = measureActiveTab(container);
      const prev = currentRectRef.current;
      if (
        prev &&
        rect &&
        prev.left === rect.left &&
        prev.width === rect.width
      ) {
        return;
      }
      if (!prev && !rect) return;

      currentRectRef.current = rect;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = applyIndicatorRect(indicator, rect, true);
    };

    const observer = new ResizeObserver(syncWithoutAnimation);
    observer.observe(container);
    const activeEl = container.querySelector<HTMLElement>("[data-tab-active='true']");
    if (activeEl) observer.observe(activeEl);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [containerRef, indicatorRef, activeIdentity, structureSignature]);

  return currentRectRef;
}

function tabItemClass(active: boolean): string {
  return cn(
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 pb-2 pt-0 font-sans text-[13.5px] transition-colors",
    active
      ? "border-ink font-semibold text-ink group-data-[indicator-ready=true]/tabbar:border-transparent"
      : "border-transparent font-normal text-muted hover:text-ink",
  );
}

function TabCountBadge({ count, active }: { count: number; active: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none",
        active ? "bg-ink text-bg" : "bg-surface-2 text-muted",
      )}
    >
      {count}
    </span>
  );
}

interface ErpLinkTabBarProps {
  items: readonly ErpLinkTabItem[];
  ariaLabel?: string;
  className?: string;
}

/**
 * Underline navigation tab bar matching the `CMP Tab Bar` component in `new_japra.pen`.
 */
export function ErpLinkTabBar({ items, ariaLabel, className }: ErpLinkTabBarProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);

  const activeItem = items.find((item) => item.active) ?? null;
  const groupKey = items.map((item) => item.href).join("|");
  const structureSignature = items
    .map((item) => `${item.href}:${item.label}:${item.count ?? ""}`)
    .join("|");

  const currentRectRef = useSlidingTabIndicator(
    navRef,
    indicatorRef,
    activeItem?.href ?? null,
    structureSignature,
    groupKey,
  );

  const handleLinkClick = useCallback(
    (item: ErpLinkTabItem) => {
      if (item.active || !navRef.current) return;
      const currentRect = currentRectRef.current ?? measureActiveTab(navRef.current);
      if (!currentRect) return;
      pendingLinkSlide = {
        groupKey,
        fromLeft: currentRect.left,
        fromWidth: currentRect.width,
        toHref: item.href,
        timestamp: Date.now(),
      };
    },
    [currentRectRef, groupKey],
  );

  return (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      className={cn(TAB_BAR_CONTAINER_CLASS, TAB_BAR_TRACK_SHADOW, className)}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          data-tab-active={item.active ? "true" : undefined}
          aria-current={item.active ? "page" : undefined}
          onClick={() => handleLinkClick(item)}
          className={tabItemClass(item.active)}
        >
          <span>{item.label}</span>
          {typeof item.count === "number" && item.count > 0 ? (
            <TabCountBadge count={item.count} active={item.active} />
          ) : null}
        </Link>
      ))}
      <span ref={indicatorRef} aria-hidden="true" className={TAB_INDICATOR_CLASS} />
    </nav>
  );
}

interface ErpTabBarProps<T extends string> {
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel?: string;
  actions?: ReactNode;
  className?: string;
}

/**
 * Interactive underline tab bar matching the `CMP Tab Bar` component in `new_japra.pen`.
 */
export function ErpTabBar<T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  actions,
  className,
}: ErpTabBarProps<T>) {
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);

  const visibleItems = items.filter((item) => item.visible !== false);
  const structureSignature = visibleItems
    .map((item) => `${item.key}:${item.label}:${item.count ?? ""}`)
    .join("|");

  useSlidingTabIndicator(tabListRef, indicatorRef, activeKey, structureSignature);

  const tabList = (
    <div
      ref={tabListRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        TAB_BAR_CONTAINER_CLASS,
        actions ? "min-w-0 flex-1" : TAB_BAR_TRACK_SHADOW,
        !actions && className,
      )}
    >
      {visibleItems.map((item) => {
        const active = item.key === activeKey;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            data-tab-active={active ? "true" : undefined}
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={tabItemClass(active)}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && item.count > 0 ? (
              <TabCountBadge count={item.count} active={active} />
            ) : null}
          </button>
        );
      })}
      <span ref={indicatorRef} aria-hidden="true" className={TAB_INDICATOR_CLASS} />
    </div>
  );

  if (!actions) {
    return tabList;
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        TAB_BAR_TRACK_SHADOW,
        className,
      )}
    >
      {tabList}
      <div className="pb-2">{actions}</div>
    </div>
  );
}
