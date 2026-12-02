"use client";

import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { isNavSubItemActive } from "@/lib/workspace/ddnsNav";
import type { DdnsNavItem } from "@/lib/workspace/nav/types";
import { SidebarNavIcon } from "./SidebarNavIcon";

interface SidebarNavGroupItemProps {
  item: DdnsNavItem;
  isActive: boolean;
  isOpen: boolean;
  pathname: string;
  currentSearch: string;
  onToggle: (itemKey: string, currentlyOpen: boolean) => void;
  onCloseMobile: () => void;
}

export function SidebarNavGroupItem({
  item,
  isActive,
  isOpen,
  pathname,
  currentSearch,
  onToggle,
  onCloseMobile,
}: SidebarNavGroupItemProps) {
  const hasChildren = Boolean(item.children && item.children.length > 0);

  return (
    <li>
      <div
        className={cn(
          "flex items-center justify-between rounded-xl transition-colors",
          isActive && !hasChildren
            ? "bg-[var(--sidebar-active-bg)] text-ink shadow-[inset_0_0_0_1px_var(--border)]"
            : isActive
              ? "text-ink"
              : item.locked
                ? "text-muted/75 hover:bg-surface-2/60"
                : "text-muted hover:bg-surface-2 hover:text-ink",
        )}
      >
        <Link
          href={item.href}
          onClick={onCloseMobile}
          title={item.lockedReason}
          className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-[13px] font-medium"
        >
          <SidebarNavIcon
            name={item.icon}
            solid={isActive}
            className={cn("size-4 shrink-0", isActive ? "text-accent" : "text-current")}
          />
          <span className="truncate">{item.label}</span>
          {isActive && !hasChildren ? (
            <span className="ml-auto size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
          ) : null}
        </Link>

        <div className="flex shrink-0 items-center gap-1 pr-1.5">
          {item.locked ? <Lock className="size-3 text-muted" aria-hidden /> : null}
          {item.pillLabel ? (
            <ErpStatusBadge
              tone="surface"
              shape="rounded"
              className="rounded-md px-1.5 font-medium text-muted"
            >
              {item.pillLabel}
            </ErpStatusBadge>
          ) : null}
          {item.badge === "Upgrade" ? (
            <ErpStatusBadge tone="lavender" className="px-2 py-0.5 text-[9.5px] font-medium">
              Upgrade
            </ErpStatusBadge>
          ) : item.badge ? (
            <ErpStatusBadge tone="surface" className="px-1.5 py-0.5 text-[9px] font-normal text-muted">
              {item.badge}
            </ErpStatusBadge>
          ) : null}
          {hasChildren ? (
            <ErpButton
              variant="ghost"
              size="xs"
              onClick={() => onToggle(item.key, isOpen)}
              aria-expanded={isOpen}
              aria-controls={`sidebar-submenu-${item.key}`}
              aria-label={`Toggle ${item.label} submenu`}
              className="gap-0 rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-ink"
            >
              <ChevronRight
                className={cn("size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]", isOpen && "rotate-90")}
                aria-hidden
              />
            </ErpButton>
          ) : null}
        </div>
      </div>

      {hasChildren && item.children ? (
        <div
          id={`sidebar-submenu-${item.key}`}
          aria-hidden={!isOpen}
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            isOpen ? "grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <ul className="ml-4 mt-0.5 space-y-0.5 border-l border-line pl-2.5">
              {item.children.map((sub) => {
                const subActive =
                  !sub.locked &&
                  isNavSubItemActive(sub, item.children ?? [], pathname, currentSearch);
                return (
                  <li key={sub.key}>
                    {sub.locked ? (
                      <span
                        title={sub.lockedReason}
                        aria-disabled="true"
                        className="flex cursor-not-allowed items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12.5px] font-normal text-muted/60"
                      >
                        <span className="truncate">{sub.label}</span>
                        <Lock className="size-3 shrink-0 text-muted/75" aria-hidden />
                      </span>
                    ) : (
                      <Link
                        href={sub.href}
                        onClick={onCloseMobile}
                        tabIndex={isOpen ? undefined : -1}
                        className={cn(
                          "flex items-center justify-between gap-2 truncate rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors",
                          subActive
                            ? "bg-[var(--sidebar-active-bg)] font-medium text-ink"
                            : "font-normal text-muted hover:bg-surface-2 hover:text-ink",
                        )}
                      >
                        <span className="truncate">{sub.label}</span>
                        {subActive ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                        ) : null}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </li>
  );
}
