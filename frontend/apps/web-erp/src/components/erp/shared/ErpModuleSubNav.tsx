"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpLinkTabBar } from "@/components/erp/shared/ErpTabBar";
import { resolveOperationChildren } from "@/lib/workspace/ddnsNav";

export interface ModuleSubTab {
  href: string;
  label: string;
  visible?: boolean;
}

interface ErpModuleSubNavProps {
  tabs: readonly ModuleSubTab[];
  variant?: "tabs" | "pills";
  ariaLabel?: string;
}

export function ErpModuleSubNav({
  tabs,
  ariaLabel,
}: ErpModuleSubNavProps) {
  const pathname = usePathname();
  const visibleTabs = tabs
    .filter((tab) => tab.visible !== false)
    .map((tab) => ({
      href: tab.href,
      label: tab.label,
      active: pathname === tab.href || pathname.startsWith(`${tab.href}/`),
    }));

  return <ErpLinkTabBar items={visibleTabs} ariaLabel={ariaLabel} />;
}

interface DdnsModuleSubNavProps {
  operationKey: string;
  labelOverrides?: Readonly<Record<string, string>>;
  variant?: "tabs" | "pills";
  ariaLabel?: string;
}

/**
 * Renders module sub-navigation tabs derived directly from the DDNS sidebar schema,
 * ensuring page-level sub-tabs never diverge from sidebar role permissions.
 */
export function DdnsModuleSubNav({
  operationKey,
  labelOverrides,
  variant,
  ariaLabel,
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

  return <ErpModuleSubNav tabs={tabs} variant={variant} ariaLabel={ariaLabel} />;
}
