"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LiquidGlassSurface } from "../ui/LiquidGlassSurface";

type LiquidTabIcon = ReactNode | ((active: boolean) => ReactNode);

interface LiquidTabBaseItem {
  key: string;
  label: string;
  icon: LiquidTabIcon;
}

export interface LiquidTabLinkItem extends LiquidTabBaseItem {
  href: string;
  onSelect?: never;
}

export interface LiquidTabActionItem extends LiquidTabBaseItem {
  href?: never;
  onSelect: () => void;
  /** Mirrors `aria-expanded` for disclosure-style actions (e.g. opening a drawer). */
  expanded?: boolean;
}

export type LiquidTabItem = LiquidTabLinkItem | LiquidTabActionItem;

interface LiquidGlassTabBarProps {
  items: readonly LiquidTabItem[];
  /** Key of the selected item; `null` hides the selection lens. */
  activeKey: string | null;
  ariaLabel: string;
  /** Render a short caption under each icon (iOS tab bar style). */
  showLabels?: boolean;
  className?: string;
}

const ITEM_CLASS =
  "liquid-tabbar__item flex h-[52px] min-w-0 cursor-pointer select-none flex-col items-center justify-center gap-0.5 rounded-full outline-offset-[-2px] transition-colors duration-200";

function renderIcon(icon: LiquidTabIcon, active: boolean): ReactNode {
  return typeof icon === "function" ? icon(active) : icon;
}

function TabContent({
  item,
  active,
  showLabels,
}: {
  item: LiquidTabItem;
  active: boolean;
  showLabels: boolean;
}) {
  return (
    <>
      <span className="liquid-tabbar__icon flex size-6 items-center justify-center" aria-hidden>
        {renderIcon(item.icon, active)}
      </span>
      {showLabels ? (
        <span className="max-w-full truncate px-1 text-[10px] font-semibold leading-none tracking-[0.01em]">
          {item.label}
        </span>
      ) : (
        <span className="sr-only">{item.label}</span>
      )}
    </>
  );
}

/**
 * Reusable floating liquid-glass tab bar.
 * Selection is a single CSS-driven lens (`--lg-index`), so switching tabs never
 * triggers layout, measurement or React re-renders beyond the bar itself.
 */
export function LiquidGlassTabBar({
  items,
  activeKey,
  ariaLabel,
  showLabels = true,
  className,
}: LiquidGlassTabBarProps) {
  const activeIndex = activeKey === null ? -1 : items.findIndex((item) => item.key === activeKey);
  const style = {
    "--lg-count": items.length,
    "--lg-index": Math.max(activeIndex, 0),
  } as CSSProperties;

  return (
    <LiquidGlassSurface
      as="nav"
      aria-label={ariaLabel}
      style={style}
      className={cn("liquid-tabbar rounded-full", className)}
    >
      <span className="liquid-tabbar__lens" data-hidden={activeIndex < 0} aria-hidden />

      {items.map((item) => {
        const active = item.key === activeKey;
        const tone = active ? "text-accent" : "text-muted [@media(hover:hover)]:hover:text-ink";

        if (item.href !== undefined) {
          return (
            <Link
              key={item.key}
              href={item.href}
              title={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(ITEM_CLASS, tone)}
            >
              <TabContent item={item} active={active} showLabels={showLabels} />
            </Link>
          );
        }

        return (
          <button
            key={item.key}
            type="button"
            title={item.label}
            onClick={item.onSelect}
            aria-expanded={item.expanded}
            className={cn(ITEM_CLASS, tone)}
          >
            <TabContent item={item} active={active} showLabels={showLabels} />
          </button>
        );
      })}
    </LiquidGlassSurface>
  );
}
