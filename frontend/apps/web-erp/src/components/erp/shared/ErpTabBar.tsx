"use client";

import Link from "next/link";
import type { ReactNode } from "react";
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

const TAB_BAR_CONTAINER_CLASS =
  "flex min-h-9 items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const TAB_BAR_TRACK_SHADOW = "shadow-[inset_0_-1px_0_0_var(--border)]";

function tabItemClass(active: boolean): string {
  return cn(
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 pb-2 pt-0 font-sans text-[13.5px] transition-colors",
    active
      ? "border-ink font-semibold text-ink"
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
  return (
    <nav
      aria-label={ariaLabel}
      className={cn(TAB_BAR_CONTAINER_CLASS, TAB_BAR_TRACK_SHADOW, className)}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={tabItemClass(item.active)}
        >
          <span>{item.label}</span>
          {typeof item.count === "number" && item.count > 0 ? (
            <TabCountBadge count={item.count} active={item.active} />
          ) : null}
        </Link>
      ))}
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
  const visibleItems = items.filter((item) => item.visible !== false);

  const tabList = (
    <div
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
