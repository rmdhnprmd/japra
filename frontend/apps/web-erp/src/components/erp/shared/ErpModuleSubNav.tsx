"use client";

import { usePathname } from "next/navigation";
import { ErpLinkTabBar } from "@/components/erp/shared/ErpTabBar";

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
