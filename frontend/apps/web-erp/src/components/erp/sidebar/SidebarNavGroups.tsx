"use client";

import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { isNavSubItemActive } from "@/lib/workspace/ddnsNav";
import type { DdnsNavGroup, DdnsNavItem } from "@/lib/workspace/nav/types";
import { SidebarNavIcon } from "./SidebarNavIcon";

const SECTION_PREFIX_BY_KEY: Record<string, string> = {
  approvals: "/approvals",
  inventory: "/inventory",
  purchasing: "/purchasing",
  sales: "/sales",
  finance: "/finance",
  hr: "/hr",
  pos: "/pos",
};

interface SidebarNavGroupsProps {
  groups: DdnsNavGroup[];
  pathname: string;
  currentSearch?: string;
  roleAccentColorVar: string;
  collapsed: boolean;
  onCloseMobile: () => void;
}

function isNavItemActive(item: DdnsNavItem, pathname: string, currentSearch: string): boolean {
  if (!item.implemented) return false;
  if (
    item.children?.some((sub) =>
      isNavSubItemActive(sub, item.children ?? [], pathname, currentSearch),
    )
  ) {
    return true;
  }
  const sectionPrefix = SECTION_PREFIX_BY_KEY[item.key] ?? item.href.split("?")[0];
  const itemBaseHref = item.href.split("?")[0];
  return (
    pathname === itemBaseHref ||
    (sectionPrefix !== "/dashboard" && pathname.startsWith(sectionPrefix))
  );
}

export function SidebarNavGroups({
  groups,
  pathname,
  currentSearch = "",
  roleAccentColorVar,
  collapsed,
  onCloseMobile,
}: SidebarNavGroupsProps) {
  const [expandedOverrides, setExpandedOverrides] = useState<
    Record<string, boolean>
  >({});

  function toggleSection(itemKey: string, currentlyOpen: boolean) {
    setExpandedOverrides((prev) => ({
      ...prev,
      [itemKey]: !currentlyOpen,
    }));
  }

  if (collapsed) {
    return (
      <nav
        aria-label="Primary Workspace Navigation"
        className="flex-1 space-y-3 overflow-y-auto px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((group, groupIndex) => (
          <div
            key={group.key}
            className={groupIndex > 0 ? "border-t border-line pt-3" : undefined}
          >
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = isNavItemActive(item, pathname, currentSearch);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      title={item.lockedReason ?? item.label}
                      aria-label={item.label}
                      className={`relative flex size-10 mx-auto items-center justify-center rounded-lg transition-colors ${
                        isActive
                          ? "bg-[var(--sidebar-active-bg)] text-ink"
                          : item.locked
                            ? "text-muted/65 hover:bg-surface-2/60"
                            : "text-muted hover:bg-surface-2 hover:text-ink"
                      }`}
                    >
                      <span
                        style={
                          isActive ? { color: roleAccentColorVar } : undefined
                        }
                      >
                        <SidebarNavIcon name={item.icon} />
                      </span>
                      {item.locked ? (
                        <Lock
                          className="absolute right-1 bottom-1 size-2.5 text-muted"
                          aria-hidden
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Primary Workspace Navigation"
      className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {groups.map((group) => (
        <div key={group.key}>
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
              {group.label}
            </span>
            {group.showViewOnlyBadge ? (
              <span className="rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[9.5px] font-medium text-muted">
                View Only
              </span>
            ) : null}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const isActive = isNavItemActive(item, pathname, currentSearch);
              const hasChildren = Boolean(
                item.children && item.children.length > 0,
              );
              const isOpen = hasChildren
                ? (expandedOverrides[item.key] ?? isActive)
                : false;

              return (
                <li key={item.key}>
                  <div
                    className={`flex items-center justify-between rounded-lg transition-colors ${
                      isActive && !hasChildren
                        ? "bg-[var(--sidebar-active-bg)] text-ink"
                        : isActive
                          ? "text-ink"
                          : item.locked
                            ? "text-muted/75 hover:bg-surface-2/60"
                            : "text-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      title={item.lockedReason}
                      className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5 text-[13px] font-medium"
                    >
                      <span
                        style={
                          isActive ? { color: roleAccentColorVar } : undefined
                        }
                      >
                        <SidebarNavIcon name={item.icon} />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1 pr-1.5">
                      {item.locked ? (
                        <Lock className="size-3 text-muted" aria-hidden />
                      ) : null}
                      {item.pillLabel ? (
                        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
                          {item.pillLabel}
                        </span>
                      ) : null}
                      {item.badge === "Upgrade" ? (
                        <span className="rounded-full border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[9.5px] text-muted">
                          Upgrade
                        </span>
                      ) : item.badge ? (
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] text-muted">
                          {item.badge}
                        </span>
                      ) : null}
                      {hasChildren ? (
                        <button
                          type="button"
                          onClick={() => toggleSection(item.key, isOpen)}
                          aria-expanded={isOpen}
                          aria-controls={`sidebar-submenu-${item.key}`}
                          aria-label={`Toggle ${item.label} submenu`}
                          className="rounded p-1 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                        >
                          <ChevronRight
                            className={cn(
                              "size-3.5 transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
                              isOpen && "rotate-90",
                            )}
                            aria-hidden
                          />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {hasChildren && item.children ? (
                    <div
                      id={`sidebar-submenu-${item.key}`}
                      aria-hidden={!isOpen}
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
                        isOpen
                          ? "grid-rows-[1fr] opacity-100"
                          : "pointer-events-none grid-rows-[0fr] opacity-0",
                      )}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div className="pt-0.5">
                          <ul
                            className={cn(
                              "ml-4 space-y-0.5 border-l border-line pl-2.5 transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
                              isOpen ? "translate-y-0" : "-translate-y-1.5",
                            )}
                          >
                            {item.children.map((sub) => {
                              const subActive =
                                !sub.locked &&
                                isNavSubItemActive(
                                  sub,
                                  item.children ?? [],
                                  pathname,
                                  currentSearch,
                                );
                              return (
                                <li key={sub.key}>
                                  {sub.locked ? (
                                    <span
                                      title={sub.lockedReason}
                                      aria-disabled="true"
                                      className="flex cursor-not-allowed items-center justify-between gap-2 rounded-md px-2 py-1 text-[12.5px] font-normal text-muted/60"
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
                                        "block truncate rounded-md px-2 py-1 text-[12.5px] transition-colors",
                                        subActive
                                          ? "bg-[var(--sidebar-active-bg)] font-semibold text-ink"
                                          : "font-normal text-muted hover:bg-surface-2 hover:text-ink",
                                      )}
                                    >
                                      {sub.label}
                                    </Link>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
