"use client";

import { ChevronDown, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { DdnsNavGroup, DdnsNavItem } from "@/lib/workspace/nav/types";
import { SidebarNavIcon } from "./SidebarNavIcon";

const SECTION_PREFIX_BY_KEY: Record<string, string> = {
  inventory: "/inventory",
  purchasing: "/purchasing",
  sales: "/sales",
  finance: "/finance",
  hr: "/hr",
};

interface SidebarNavGroupsProps {
  groups: DdnsNavGroup[];
  pathname: string;
  roleAccentColorVar: string;
  collapsed: boolean;
  onCloseMobile: () => void;
}

function isNavItemActive(item: DdnsNavItem, pathname: string): boolean {
  if (!item.implemented) return false;
  if (item.children?.some((sub) => pathname === sub.href || pathname.startsWith(`${sub.href}/`))) {
    return true;
  }
  const sectionPrefix = SECTION_PREFIX_BY_KEY[item.key] ?? item.href;
  return (
    pathname === item.href ||
    (sectionPrefix !== "/dashboard" && pathname.startsWith(sectionPrefix))
  );
}

export function SidebarNavGroups({
  groups,
  pathname,
  roleAccentColorVar,
  collapsed,
  onCloseMobile,
}: SidebarNavGroupsProps) {
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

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
        className="flex-1 space-y-3 overflow-y-auto px-2 py-3"
      >
        {groups.map((group, groupIndex) => (
          <div
            key={group.key}
            className={groupIndex > 0 ? "border-t border-line pt-3" : undefined}
          >
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = isNavItemActive(item, pathname);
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
                      <span style={isActive ? { color: roleAccentColorVar } : undefined}>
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
      className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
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
              const isActive = isNavItemActive(item, pathname);
              const hasChildren = Boolean(item.children && item.children.length > 0);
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
                      <span style={isActive ? { color: roleAccentColorVar } : undefined}>
                        <SidebarNavIcon name={item.icon} />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1 pr-1.5">
                      {item.locked ? <Lock className="size-3 text-muted" aria-hidden /> : null}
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
                          aria-label={`Toggle ${item.label} submenu`}
                          className="rounded p-1 text-muted hover:bg-surface-2 hover:text-ink"
                        >
                          {isOpen ? (
                            <ChevronDown className="size-3.5" aria-hidden />
                          ) : (
                            <ChevronRight className="size-3.5" aria-hidden />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {hasChildren && isOpen && item.children ? (
                    <ul className="mt-0.5 ml-4 space-y-0.5 border-l border-line pl-2.5">
                      {item.children.map((sub) => {
                        const subActive =
                          pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                        return (
                          <li key={sub.key}>
                            <Link
                              href={sub.href}
                              onClick={onCloseMobile}
                              className={`block truncate rounded-md px-2 py-1 text-[12.5px] transition-colors ${
                                subActive
                                  ? "bg-[var(--sidebar-active-bg)] font-semibold text-ink"
                                  : "font-normal text-muted hover:bg-surface-2 hover:text-ink"
                              }`}
                            >
                              {sub.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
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
