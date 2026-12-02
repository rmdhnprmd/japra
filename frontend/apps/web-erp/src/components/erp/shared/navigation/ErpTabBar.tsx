"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useErpShellActions } from "../../ErpShellActionsContext";
import { InlineButtonTabBar, InlineLinkTabBar, TabCountBadge } from "./ErpInlineTabBar";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";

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

const FOLDER_WRAPPER_CLASS =
  "erp-folder-tabbar erp-hero-surface sticky z-[19] -mx-[var(--erp-frame-px)] flex items-end gap-1.5 border-b border-line/80 px-[var(--erp-frame-px)] transition-shadow duration-200";
const FOLDER_NAV_CLASS =
  "-mb-px flex min-w-0 flex-1 items-end gap-1 overflow-x-auto overflow-y-hidden pr-6 pt-1 [scrollbar-width:none] sm:gap-1.5 sm:pr-0 [&::-webkit-scrollbar]:hidden";

function folderTabClass(active: boolean): string {
  return cn(
    "inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-t-[14px] font-sans text-[12.5px] transition-colors sm:h-11 sm:gap-2 sm:text-[13.5px]",
    active
      ? "relative z-10 border border-b-0 border-line/80 bg-surface px-3.5 font-medium text-ink shadow-[0_-4px_12px_-6px_rgba(17,18,21,0.06)] sm:px-5"
      : "mb-px px-2.5 font-normal text-muted hover:text-ink sm:px-4",
  );
}

const FOLDER_SCROLL_FADE_CLASS =
  "pointer-events-none absolute inset-y-0 right-0 z-20 w-7 bg-gradient-to-l from-[var(--erp-hero-base)] to-transparent sm:hidden";

export function ErpLinkTabBar({
  items,
  ariaLabel,
  variant = "folder",
  leadingHref,
  leadingLabel,
  className,
}: {
  items: readonly ErpLinkTabItem[];
  ariaLabel?: string;
  variant?: "folder" | "inline" | "docked" | "rail";
  leadingHref?: string;
  leadingLabel?: string;
  className?: string;
}) {
  const { isHeaderCompact } = useErpShellActions();
  const isFolder = variant === "folder" || variant === "docked";
  if (!isFolder) {
    return <InlineLinkTabBar items={items} ariaLabel={ariaLabel} className={className} />;
  }

  return (
    <div
      data-compact={isHeaderCompact ? "true" : "false"}
      className={cn(FOLDER_WRAPPER_CLASS, className)}
    >
      {leadingHref ? (
        <Link
          href={leadingHref}
          aria-label={leadingLabel ?? "Settings"}
          className="mt-1 mb-1.5 mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-xl text-ink/70 transition hover:bg-surface/60 hover:text-ink"
        >
          <ErpSolidIcon name="settings" solid className="size-4" />
        </Link>
      ) : null}
      <div className="relative min-w-0 flex-1">
        <nav aria-label={ariaLabel} className={FOLDER_NAV_CLASS}>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={folderTabClass(item.active)}
            >
              <span>{item.label}</span>
              <TabCountBadge count={item.count} active={item.active} />
            </Link>
          ))}
        </nav>
        <span aria-hidden="true" className={FOLDER_SCROLL_FADE_CLASS} />
      </div>
    </div>
  );
}

export function ErpTabBar<T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  actions,
  variant = "inline",
  className,
}: {
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel?: string;
  actions?: ReactNode;
  variant?: "inline" | "folder";
  className?: string;
}) {
  const { isHeaderCompact } = useErpShellActions();
  const visibleItems = items.filter((item) => item.visible !== false);

  if (variant === "inline") {
    return (
      <InlineButtonTabBar
        items={visibleItems}
        activeKey={activeKey}
        onChange={onChange}
        ariaLabel={ariaLabel}
        actions={actions}
        className={className}
      />
    );
  }

  return (
    <div
      data-compact={isHeaderCompact ? "true" : "false"}
      className={cn(FOLDER_WRAPPER_CLASS, "justify-between gap-3", className)}
    >
      <div className="relative min-w-0 flex-1">
        <div role="tablist" aria-label={ariaLabel} className={FOLDER_NAV_CLASS}>
          {visibleItems.map((item) => {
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
                <span>{item.label}</span>
                <TabCountBadge count={item.count} active={active} />
              </button>
            );
          })}
        </div>
        <span aria-hidden="true" className={FOLDER_SCROLL_FADE_CLASS} />
      </div>
      {actions ? <div className="pt-1 pb-1.5">{actions}</div> : null}
    </div>
  );
}
