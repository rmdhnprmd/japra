"use client";

import type {
  ManufacturingBomRecord,
  ManufacturingWorkOrdersOverviewResponse,
  ProductDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useErpWorkspaceRefresh } from "@/components/erp/shared/hooks/useErpWorkspaceRefresh";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import { fetchManufacturingBoms, fetchWorkOrders } from "@/lib/workspace/client/manufacturingClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { BomCatalogTab } from "./BomCatalogTab";
import { WorkOrdersTab } from "./WorkOrdersTab";

type ManufacturingTab = "work_orders" | "boms";

export function ManufacturingWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { setErrorMessage } = feedback;

  const [tab, setTab] = useState<ManufacturingTab>("work_orders");
  const [overview, setOverview] = useState<ManufacturingWorkOrdersOverviewResponse | null>(null);
  const [boms, setBoms] = useState<ManufacturingBomRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const branches = useMemo(
    () =>
      (context?.organization.business_units ?? []).flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: `${u.name} — ${b.name}` })),
      ),
    [context],
  );
  const defaultBranchId = branchParam ?? branches[0]?.id ?? "";

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
      try {
        const [woRes, bomRes, prodRes] = await Promise.all([
          fetchWorkOrders(branchParam),
          fetchManufacturingBoms(branchParam),
          fetchInventoryProducts({ branch_id: branchParam }),
        ]);
        if (!isCurrent()) return;
        setOverview(woRes);
        setBoms(bomRes.boms);
        setProducts(prodRes.ok ? prodRes.data.data : []);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load Manufacturing workspace.",
        );
      }
    },
    [branchParam, setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadAll);
  const { handleRefresh, handleError, handleManualRefresh } = useErpWorkspaceRefresh(
    feedback,
    reload,
  );

  const tabItems = [
    {
      key: "work_orders" as const,
      label: "Work Orders",
      count: overview?.work_orders.length || undefined,
    },
    {
      key: "boms" as const,
      label: "Bills of Materials",
      count: boms.length || undefined,
    },
  ];

  return (
    <ErpListWorkspaceShell<ManufacturingTab>
      title="BOM & Manufacturing Light"
      description="Manage Bills of Materials, Production Work Orders, raw material WIP issue, and Finished Goods costing."
      headerActions={
        <ErpRefreshButton refreshing={loading} onClick={() => void handleManualRefresh()} />
      }
      tabs={{
        ariaLabel: "Manufacturing sections",
        activeKey: tab,
        onChange: setTab,
        items: tabItems,
      }}
      feedback={feedback}
      beforeContent={
        overview ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <ErpStatCard
              label="Active BOMs"
              value={formatGroupedNumber(overview.summary.active_boms)}
            />
            <ErpStatCard
              label="Draft WOs"
              value={formatGroupedNumber(overview.summary.draft_orders)}
            />
            <ErpStatCard
              label="Released WOs"
              value={formatGroupedNumber(overview.summary.released_orders)}
            />
            <ErpStatCard
              label="In Progress"
              value={formatGroupedNumber(overview.summary.in_progress_orders)}
              valueClassName={overview.summary.in_progress_orders > 0 ? "text-warning-ink" : undefined}
            />
            <ErpStatCard
              label="Completed"
              value={formatGroupedNumber(overview.summary.completed_orders)}
              valueClassName={overview.summary.completed_orders > 0 ? "text-positive" : undefined}
            />
          </div>
        ) : null
      }
      loading={loading}
      loadingMessage="Loading Manufacturing data..."
      className="space-y-6"
    >
      {tab === "work_orders" ? (
        <WorkOrdersTab
          workOrders={overview?.work_orders ?? []}
          activeBoms={boms.filter((b) => b.status === "ACTIVE")}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      ) : (
        <BomCatalogTab
          boms={boms}
          products={products}
          branches={branches}
          defaultBranchId={defaultBranchId}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
