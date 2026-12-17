"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { isPosSupervisoryDeviceManager } from "@/lib/workspace/ddnsNav";

export type PosTabKey = "devices" | "channels" | "sync" | "anomalies" | "quarantine" | "orders";

function parseInitialTab(
  rawTab: string | null,
  isHardSuspended: boolean,
  canAccessDevicesTab: boolean,
  canAccessAnomaliesTab: boolean,
  preferOrdersDefault: boolean,
): PosTabKey {
  if (isHardSuspended) return "quarantine";
  if (rawTab === "sync" || rawTab === "quarantine" || rawTab === "orders" || rawTab === "channels") return rawTab;
  if (rawTab === "anomalies" && canAccessAnomaliesTab) return "anomalies";
  if (rawTab === "devices" && canAccessDevicesTab) return "devices";
  if (!canAccessDevicesTab || preferOrdersDefault) return "orders";
  return "devices";
}

/**
 * Manages POS workspace active tab state, role-based tab gating, and URL query sync.
 */
export function usePosWorkspaceTabs(
  context: WorkspaceContextDto | null,
  selectedScope: SelectedScope,
) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tenantStatus = (context?.tenant?.status ?? "").toUpperCase();
  const isHardSuspended = tenantStatus === "HARD_SUSPENDED";
  const isTrial = tenantStatus === "TRIAL";
  const isTa = Boolean(context?.user.is_tenant_admin);
  const isDeviceSupervisor = isPosSupervisoryDeviceManager(context, selectedScope);
  const canAccessDevicesTab = isTa || isDeviceSupervisor;
  const canAccessAnomaliesTab = isTa || isDeviceSupervisor;
  const preferOrdersDefault = isTa && !isDeviceSupervisor;

  const queryKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{ query: string; tab: PosTabKey } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryKey
      ? tabOverride.tab
      : parseInitialTab(
          searchParams.get("tab"),
          isHardSuspended,
          canAccessDevicesTab,
          canAccessAnomaliesTab,
          preferOrdersDefault,
        );

  const defaultTab: PosTabKey = isHardSuspended
    ? "quarantine"
    : !canAccessDevicesTab || preferOrdersDefault
      ? "orders"
      : "devices";

  function handleTabChange(nextTab: PosTabKey) {
    setTabOverride({ query: queryKey, tab: nextTab });
    const nextParams = new URLSearchParams(queryKey);
    if (nextTab === defaultTab) nextParams.delete("tab");
    else nextParams.set("tab", nextTab);
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }

  return {
    isHardSuspended,
    isTa,
    isTrial,
    canAccessDevicesTab,
    canAccessAnomaliesTab,
    activeTab,
    handleTabChange,
  };
}
