"use client";

import { usePathname } from "next/navigation";
import { useMemo, type MouseEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpLinkTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { resolveOperationChildren } from "@/lib/workspace/ddnsNav";

export interface ModuleSubTab {
  href: string;
  label: string;
  visible?: boolean;
  active?: boolean;
}

interface ErpModuleSubNavProps {
  tabs: readonly ModuleSubTab[];
  ariaLabel?: string;
  onGuardNavigate?: (href: string) => boolean;
}

export function ErpModuleSubNav({
  tabs,
  ariaLabel,
  onGuardNavigate,
}: ErpModuleSubNavProps) {
  const pathname = usePathname();
  const visibleTabs = tabs
    .filter((tab) => tab.visible !== false)
    .map((tab) => ({
      href: tab.href,
      label: tab.label,
      active:
        tab.active ??
        (pathname === tab.href || pathname.startsWith(`${tab.href}/`)),
    }));

  const tabBar = <ErpLinkTabBar items={visibleTabs} ariaLabel={ariaLabel} />;

  if (!onGuardNavigate) {
    return tabBar;
  }

  function handleClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (!onGuardNavigate) return;
    const anchor = (e.target as HTMLElement).closest("a");
    const href = anchor?.getAttribute("href");
    if (href && !onGuardNavigate(href)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return <div onClickCapture={handleClickCapture}>{tabBar}</div>;
}

interface DdnsModuleSubNavProps {
  operationKey: string;
  labelOverrides?: Readonly<Record<string, string>>;
  ariaLabel?: string;
  onGuardNavigate?: (href: string) => boolean;
}

/**
 * Renders module sub-navigation tabs derived directly from the DDNS sidebar schema,
 * ensuring page-level sub-tabs never diverge from sidebar role permissions.
 */
export function DdnsModuleSubNav({
  operationKey,
  labelOverrides,
  ariaLabel,
  onGuardNavigate,
}: DdnsModuleSubNavProps) {
  const { context, selectedScope } = useWorkspaceContext();
  const tabs = useMemo<ModuleSubTab[]>(
    () =>
      resolveOperationChildren(context, selectedScope, operationKey).map((sub) => ({
        href: sub.href,
        label: labelOverrides?.[sub.key] ?? sub.label,
      })),
    [context, selectedScope, operationKey, labelOverrides],
  );

  return (
    <ErpModuleSubNav
      tabs={tabs}
      ariaLabel={ariaLabel}
      onGuardNavigate={onGuardNavigate}
    />
  );
}
