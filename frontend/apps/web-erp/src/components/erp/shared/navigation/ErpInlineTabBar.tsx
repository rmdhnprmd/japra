"use client";

import Link from "next/link";
import { useCallback, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { ErpButtonTabItem, ErpLinkTabItem } from "./ErpTabBar";
import { measureActiveTab, queueLinkTabSlide, useSlidingTabIndicator } from "../hooks/useSlidingTabIndicator";

const INLINE_NAV_CLASS =
  "group/tabbar relative flex min-h-10 items-center gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const INLINE_INDICATOR_CLASS =
  "pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-accent opacity-0 will-change-[transform,width] motion-safe:transition-[transform,width] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)] [.light_&]:bg-ink";

function inlineTabClass(active: boolean): string {
  return cn(
    "inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-1 font-sans text-[13.5px] transition-colors",
    active
      ? "border-accent font-medium text-ink [.light_&]:border-ink group-data-[indicator-ready=true]/tabbar:border-transparent"
      : "border-transparent font-normal text-muted hover:text-ink",
  );
}

export function TabCountBadge({ count, active }: { count?: number; active: boolean }) {
  if (typeof count !== "number" || count <= 0) return null;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 font-mono text-[10px] font-medium leading-none",
        active ? "bg-tint-lavender text-[var(--tint-ink-lavender)]" : "bg-surface-2 text-muted",
      )}
    >
      {count}
    </span>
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
    <div className={cn("rounded-[14px] border border-line bg-surface-2/60 px-3", className)}>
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
            <TabCountBadge count={item.count} active={item.active} />
          </Link>
        ))}
        <span ref={indicatorRef} aria-hidden="true" className={INLINE_INDICATOR_CLASS} />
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
  className,
}: {
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const signature = items.map((i) => `${i.key}:${i.label}:${i.count ?? ""}`).join("|");

  useSlidingTabIndicator(tabListRef, indicatorRef, activeKey, signature);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/60 px-3",
        className,
      )}
    >
      <div
        ref={tabListRef}
        role="tablist"
        aria-label={ariaLabel}
        className={cn(INLINE_NAV_CLASS, actions ? "min-w-0 flex-1" : "w-full")}
      >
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
              className={inlineTabClass(active)}
            >
              <span>{item.label}</span>
              <TabCountBadge count={item.count} active={active} />
            </button>
          );
        })}
        <span ref={indicatorRef} aria-hidden="true" className={INLINE_INDICATOR_CLASS} />
      </div>
      {actions ? <div className="py-1.5">{actions}</div> : null}
    </div>
  );
}
