"use client";

import Link from "next/link";
import { useCallback, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { ErpButtonTabItem, ErpLinkTabItem } from "./ErpTabBar.types";
import { measureActiveTab, queueLinkTabSlide, useSlidingTabIndicator } from "../hooks/useSlidingTabIndicator";

const PILL_TRACK_CLASS =
  "flex w-fit min-w-0 max-w-full rounded-full border border-line/80 bg-surface p-[3px] shadow-[0_1px_2px_rgba(17,18,21,0.04)]";
const PILL_TRACK_SM_CLASS =
  "inline-flex min-w-0 max-w-full rounded-full border border-line bg-surface-2/60 p-0.5";
const INLINE_NAV_CLASS =
  "group/tabbar relative flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function inlineIndicatorClass(tone: "cta" | "surface") {
  return cn(
    "pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full opacity-0 will-change-[transform,width] motion-safe:transition-[transform,width] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]",
    tone === "surface" ? "bg-surface shadow-xs" : "bg-[var(--cta-bg)]",
  );
}

function inlineTabClass(
  active: boolean,
  size: "default" | "sm" = "default",
  tone: "cta" | "surface" = "cta",
): string {
  return cn(
    "relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full font-sans font-medium transition-colors duration-200",
    size === "sm" ? "h-6 px-2.5 text-[11px]" : "h-[30px] px-3.5 text-[12.5px]",
    active
      ? cn(
          tone === "surface"
            ? "bg-surface text-ink shadow-xs"
            : "bg-[var(--cta-bg)] text-[var(--cta-ink)]",
          "group-data-[indicator-ready=true]/tabbar:bg-transparent group-data-[indicator-ready=true]/tabbar:shadow-none",
        )
      : tone === "surface"
        ? "text-muted hover:text-ink"
        : "text-ink/85 hover:text-ink",
  );
}

export function ErpTabCount({
  count,
  className,
}: {
  count?: number;
  className?: string;
}) {
  if (typeof count !== "number" || count <= 0) return null;
  return (
    <span className={cn("tabular-nums transition-colors duration-200", className)}>
      {count}
    </span>
  );
}

function InlineTabCount({
  count,
  active,
  tone = "cta",
}: {
  count?: number;
  active: boolean;
  tone?: "cta" | "surface";
}) {
  return (
    <ErpTabCount
      count={count}
      className={
        active
          ? tone === "surface"
            ? "text-ink/60"
            : "text-[var(--cta-ink)]/60"
          : "text-muted/80"
      }
    />
  );
}

export function InlineLinkTabBar({
  items,
  ariaLabel,
  className,
}: {
  items: readonly ErpLinkTabItem[];
  ariaLabel?: string;
  className?: string;
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const activeItem = items.find((item) => item.active) ?? null;
  const groupKey = items.map((item) => item.href).join("|");
  const signature = items.map((i) => `${i.href}:${i.label}:${i.count ?? ""}`).join("|");

  const currentRectRef = useSlidingTabIndicator(
    navRef,
    indicatorRef,
    activeItem?.href ?? null,
    signature,
    groupKey,
  );

  const handleLinkClick = useCallback(
    (item: ErpLinkTabItem) => {
      if (item.active || !navRef.current) return;
      const rect = currentRectRef.current ?? measureActiveTab(navRef.current);
      if (rect) queueLinkTabSlide(groupKey, rect.left, rect.width, item.href);
    },
    [currentRectRef, groupKey],
  );

  return (
    <div className={cn(PILL_TRACK_CLASS, className)}>
      <nav ref={navRef} aria-label={ariaLabel} className={INLINE_NAV_CLASS}>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            data-tab-active={item.active ? "true" : undefined}
            aria-current={item.active ? "page" : undefined}
            onClick={() => handleLinkClick(item)}
            className={inlineTabClass(item.active)}
          >
            <span>{item.label}</span>
            <InlineTabCount count={item.count} active={item.active} />
          </Link>
        ))}
        <span ref={indicatorRef} aria-hidden="true" className={inlineIndicatorClass("cta")} />
      </nav>
    </div>
  );
}

export function InlineButtonTabBar<T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  actions,
  size = "default",
  tone = "cta",
  className,
}: {
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel?: string;
  actions?: ReactNode;
  size?: "default" | "sm";
  tone?: "cta" | "surface";
  className?: string;
}) {
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const signature = items.map((i) => `${i.key}:${i.label}:${i.count ?? ""}`).join("|");

  useSlidingTabIndicator(tabListRef, indicatorRef, activeKey, signature);

  const tabBar = (
    <div
      className={cn(
        size === "sm" ? PILL_TRACK_SM_CLASS : PILL_TRACK_CLASS,
        !actions && className,
      )}
    >
      <div ref={tabListRef} role="tablist" aria-label={ariaLabel} className={INLINE_NAV_CLASS}>
        {items.map((item) => {
          const active = item.key === activeKey;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              data-tab-active={active ? "true" : undefined}
              aria-selected={active}
              onClick={() => onChange(item.key)}
              className={inlineTabClass(active, size, tone)}
            >
              <span>{item.label}</span>
              <InlineTabCount count={item.count} active={active} tone={tone} />
            </button>
          );
        })}
        <span ref={indicatorRef} aria-hidden="true" className={inlineIndicatorClass(tone)} />
      </div>
    </div>
  );

  if (!actions) return tabBar;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-between gap-3 lg:flex-nowrap",
        className,
      )}
    >
      {tabBar}
      <div className="w-full max-w-full min-w-0 sm:ml-auto sm:w-auto sm:shrink-0">{actions}</div>
    </div>
  );
}
