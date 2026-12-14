"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { useErpShellActions } from "../../ErpShellActionsContext";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";
import { ErpTabCount } from "./ErpInlineTabBar";
import type { ErpButtonTabItem, ErpLinkTabItem } from "./ErpTabBar.types";

const FOLDER_WRAPPER_CLASS =
  "erp-folder-tabbar erp-hero-surface sticky z-[19] -mx-[var(--erp-frame-px)] flex items-end gap-2 px-[var(--erp-frame-px)] transition-shadow duration-200";

const FOLDER_SCROLL_FADE_CLASS =
  "pointer-events-none absolute inset-y-0 right-0 z-20 w-7 bg-gradient-to-l from-[var(--erp-hero-base)] to-transparent sm:hidden";

const FOLDER_LEADING_PILL_CLASS =
  "mb-2 inline-flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[var(--erp-folder-pill-bg)] text-ink/75 transition-colors duration-150 hover:bg-[var(--erp-folder-pill-hover)] hover:text-ink sm:size-9";

function folderTabClass(active: boolean): string {
  return cn(
    "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap font-sans transition-colors duration-150 sm:gap-2",
    active
      ? "relative z-10 mx-2 h-11 rounded-t-[20px] bg-surface px-5 text-[13.5px] font-medium text-ink first:ml-0 sm:h-[46px] sm:px-6 sm:text-[14.5px]"
      : "mb-2 h-[34px] rounded-full bg-[var(--erp-folder-pill-bg)] px-3.5 text-[12.5px] font-medium text-ink/75 hover:bg-[var(--erp-folder-pill-hover)] hover:text-ink sm:h-9 sm:px-4 sm:text-[13px]",
  );
}

/**
 * Concave bottom corner fillet that seamlessly fuses an active folder tab
 * into the `bg-surface` panel below, even over gradient hero surfaces.
 */
export function FolderTabScoop({ side }: { side: "left" | "right" }) {
  const isLeft = side === "left";
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute bottom-0 size-4 shrink-0",
        isLeft ? "right-[calc(100%-0.5px)]" : "left-[calc(100%-0.5px)]",
      )}
    >
      <path
        d={isLeft ? "M16 0A16 16 0 0 1 0 16H16V0Z" : "M0 0A16 16 0 0 0 16 16H0V0Z"}
        fill="var(--surface)"
      />
    </svg>
  );
}

function FolderTabItemContent({
  label,
  count,
  active,
  omitLeftScoop = false,
}: {
  label: string;
  count?: number;
  active: boolean;
  omitLeftScoop?: boolean;
}) {
  return (
    <>
      {active && !omitLeftScoop ? <FolderTabScoop side="left" /> : null}
      <span>{label}</span>
      <ErpTabCount
        count={count}
        className={active ? "text-muted" : "text-muted/85"}
      />
      {active ? <FolderTabScoop side="right" /> : null}
    </>
  );
}

interface ErpFolderTabShellProps {
  leading?: ReactNode;
  actions?: ReactNode;
  firstTabActive?: boolean;
  className?: string;
  children: (navClassName: string) => ReactNode;
}

/**
 * Reusable sticky folder-style tab bar shell shared by link-based and button-based tabs.
 */
export function ErpFolderTabShell({
  leading,
  actions,
  firstTabActive = false,
  className,
  children,
}: ErpFolderTabShellProps) {
  const { isHeaderCompact } = useErpShellActions();
  const isFirstActiveFlush = firstTabActive && !leading;
  const navClassName = cn(
    "flex min-w-0 flex-1 items-end gap-2 overflow-x-auto overflow-y-hidden pt-1.5 pr-8 [scrollbar-width:none] sm:pr-4 [&::-webkit-scrollbar]:hidden",
    leading ? "pl-4" : "-ml-4 pl-4",
  );

  return (
    <div
      data-compact={isHeaderCompact ? "true" : "false"}
      data-first-active={isFirstActiveFlush ? "true" : "false"}
      className={cn(
        FOLDER_WRAPPER_CLASS,
        actions ? "justify-between gap-3" : null,
        className,
      )}
    >
      {leading}
      <div className="relative min-w-0 flex-1">
        {children(navClassName)}
        <span aria-hidden="true" className={FOLDER_SCROLL_FADE_CLASS} />
      </div>
      {actions ? <div className="mb-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

function useScrollActiveFolderTab(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string | undefined,
  selector: string,
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !activeKey || container.scrollWidth <= container.clientWidth) return;
    const activeEl = container.querySelector<HTMLElement>(selector);
    if (!activeEl) return;
    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const activeOffsetLeft = activeRect.left - containerRect.left + container.scrollLeft;
    const centeredLeft = activeOffsetLeft - (container.clientWidth - activeRect.width) / 2;
    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    const targetLeft = Math.max(0, Math.min(centeredLeft, maxScrollLeft));
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ left: targetLeft, behavior: reducedMotion ? "auto" : "smooth" });
  }, [containerRef, activeKey, selector]);
}

export function FolderLinkTabBar({
  items,
  ariaLabel,
  leadingHref,
  leadingLabel,
  trailing,
  className,
}: {
  items: readonly ErpLinkTabItem[];
  ariaLabel?: string;
  leadingHref?: string;
  leadingLabel?: string;
  trailing?: ReactNode;
  className?: string;
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const activeHref = items.find((item) => item.active)?.href;
  useScrollActiveFolderTab(navRef, activeHref, '[aria-current="page"]');

  const leading = leadingHref ? (
    <Link
      href={leadingHref}
      aria-label={leadingLabel ?? "Settings"}
      className={FOLDER_LEADING_PILL_CLASS}
    >
      <ErpSolidIcon name="settings" solid className="size-4" />
    </Link>
  ) : null;
  const isFirstTabActive = Boolean(items[0]?.active);
  const omitFirstLeftScoop = isFirstTabActive && !leading;

  return (
    <ErpFolderTabShell
      leading={leading}
      firstTabActive={isFirstTabActive}
      className={className}
    >
      {(navClassName) => (
        <nav ref={navRef} aria-label={ariaLabel} className={navClassName}>
          {items.map((item, idx) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={folderTabClass(item.active)}
            >
              <FolderTabItemContent
                label={item.label}
                count={item.count}
                active={item.active}
                omitLeftScoop={idx === 0 && omitFirstLeftScoop}
              />
            </Link>
          ))}
          {trailing}
        </nav>
      )}
    </ErpFolderTabShell>
  );
}

export function FolderButtonTabBar<T extends string>({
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
  useScrollActiveFolderTab(tabListRef, activeKey, '[aria-selected="true"]');
  const isFirstTabActive = items[0]?.key === activeKey;

  return (
    <ErpFolderTabShell
      actions={actions}
      firstTabActive={isFirstTabActive}
      className={className}
    >
      {(navClassName) => (
        <div ref={tabListRef} role="tablist" aria-label={ariaLabel} className={navClassName}>
          {items.map((item, idx) => {
            const active = item.key === activeKey;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange(item.key)}
                className={folderTabClass(active)}
              >
                <FolderTabItemContent
                  label={item.label}
                  count={item.count}
                  active={active}
                  omitLeftScoop={idx === 0 && isFirstTabActive}
                />
              </button>
            );
          })}
        </div>
      )}
    </ErpFolderTabShell>
  );
}
