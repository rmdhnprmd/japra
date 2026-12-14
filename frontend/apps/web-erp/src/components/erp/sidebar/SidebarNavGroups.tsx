"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { isNavSubItemActive } from "@/lib/workspace/ddnsNav";
import type { DdnsNavGroup, DdnsNavItem } from "@/lib/workspace/nav/types";
import { SidebarNavGroupItem } from "./SidebarNavGroupItem";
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
  collapsed: boolean;
  onCloseMobile: () => void;
}

function matchesPathPrefix(pathname: string, prefix: string): boolean {
  if (!prefix) return false;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isNavItemActive(item: DdnsNavItem, pathname: string, currentSearch: string): boolean {
  if (!item.implemented) return false;
  if (item.children?.some((sub) => isNavSubItemActive(sub, item.children ?? [], pathname, currentSearch))) {
    return true;
  }
  const sectionPrefix = SECTION_PREFIX_BY_KEY[item.key] ?? item.href.split("?")[0];
  const itemBaseHref = item.href.split("?")[0];
  return (
    pathname === itemBaseHref ||
    (sectionPrefix !== "/dashboard" && matchesPathPrefix(pathname, sectionPrefix))
  );
}

function ScrollFadeOverlay({ visible }: { visible: boolean }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-12 transition-opacity duration-200 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        className="absolute inset-0 backdrop-blur-[3px]"
        style={{
          maskImage: "linear-gradient(to bottom, transparent 0%, black 75%)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 75%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--sidebar-bg) 78%, transparent) 55%, var(--sidebar-bg) 100%)",
        }}
      />
    </div>
  );
}

export function SidebarNavGroups({
  groups,
  pathname,
  currentSearch = "",
  collapsed,
  onCloseMobile,
}: SidebarNavGroupsProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollFade = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    setCanScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 6);
  }, []);

  useEffect(() => {
    updateScrollFade();
    const observer = new ResizeObserver(() => updateScrollFade());
    if (navRef.current) observer.observe(navRef.current);
    if (contentRef.current) observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [collapsed, groups, expandedOverrides, updateScrollFade]);

  function toggleSection(itemKey: string, currentlyOpen: boolean) {
    setExpandedOverrides((prev) => ({ ...prev, [itemKey]: !currentlyOpen }));
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <nav
        ref={navRef}
        onScroll={updateScrollFade}
        aria-label="Primary Workspace Navigation"
        className={`flex-1 overflow-y-auto pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          collapsed ? "px-2 pt-3" : "px-3 pt-2"
        }`}
      >
        <div ref={contentRef} className={collapsed ? "space-y-3" : "space-y-4"}>
          {collapsed
            ? groups.map((group, groupIndex) => (
                <div key={group.key} className={groupIndex > 0 ? "border-t border-line pt-3" : undefined}>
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
                            className={`relative mx-auto flex size-10 items-center justify-center rounded-xl transition-colors ${
                              isActive
                                ? "bg-[var(--sidebar-active-bg)] text-accent shadow-[inset_0_0_0_1px_var(--border)]"
                                : item.locked
                                  ? "text-muted/65 hover:bg-surface-2/60"
                                  : "text-muted hover:bg-surface-2 hover:text-ink"
                            }`}
                          >
                            <SidebarNavIcon name={item.icon} solid={isActive} />
                            {item.locked ? (
                              <Lock className="absolute right-1 bottom-1 size-2.5 text-muted" aria-hidden />
                            ) : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            : groups.map((group) => (
                <div key={group.key}>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-muted">
                      {group.label}
                    </span>
                    {group.showViewOnlyBadge ? (
                      <ErpStatusBadge tone="lavender" className="px-2 py-0.5 text-[9.5px] font-medium">
                        View Only
                      </ErpStatusBadge>
                    ) : null}
                  </div>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const isActive = isNavItemActive(item, pathname, currentSearch);
                      const hasChildren = Boolean(item.children && item.children.length > 0);
                      const isOpen = hasChildren ? (expandedOverrides[item.key] ?? isActive) : false;
                      return (
                        <SidebarNavGroupItem
                          key={item.key}
                          item={item}
                          isActive={isActive}
                          isOpen={isOpen}
                          pathname={pathname}
                          currentSearch={currentSearch}
                          onToggle={toggleSection}
                          onCloseMobile={onCloseMobile}
                        />
                      );
                    })}
                  </ul>
                </div>
              ))}
        </div>
      </nav>
      <ScrollFadeOverlay visible={canScrollDown} />
    </div>
  );
}
