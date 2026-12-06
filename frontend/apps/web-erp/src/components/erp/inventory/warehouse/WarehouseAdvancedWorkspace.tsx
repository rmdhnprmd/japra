"use client";

import type {
  ExpiryAlertRecord,
  InventoryBatchRecord,
  ProductDto,
  WarehouseBinRecord,
  WarehouseOverviewDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useErpWorkspaceRefresh } from "@/components/erp/shared/hooks/useErpWorkspaceRefresh";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import {
  fetchExpiryAlerts,
  fetchInventoryBatches,
  fetchWarehouseBins,
  fetchWarehouseOverview,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { BatchesTab } from "./BatchesTab";
import { BinsTab } from "./BinsTab";
import { ExpiryAlertsTab } from "./ExpiryAlertsTab";

type WarehouseTab = "batches" | "bins" | "expiry";

export function WarehouseAdvancedWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { setErrorMessage } = feedback;

  const [tab, setTab] = useState<WarehouseTab>("batches");
  const [overview, setOverview] = useState<WarehouseOverviewDto | null>(null);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([]);
  const [alerts, setAlerts] = useState<ExpiryAlertRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const branches = useMemo(
    () =>
      context?.organization.business_units.flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: b.name })),
      ) ?? [],
    [context],
  );
  const defaultBranchId = branchParam ?? branches[0]?.id ?? "";

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
      try {
        const [ovRes, binRes, batchRes, alertRes, prodRes] = await Promise.all([
          fetchWarehouseOverview(branchParam),
          fetchWarehouseBins(branchParam),
          fetchInventoryBatches({ branch_id: branchParam }),
          fetchExpiryAlerts(branchParam, 90),
          fetchInventoryProducts({ branch_id: branchParam }),
        ]);
        if (!isCurrent()) return;
        setOverview(ovRes.overview);
        setBins(binRes.bins);
        setBatches(batchRes.batches);
        setAlerts(alertRes.alerts);
        setProducts(prodRes.ok ? prodRes.data.data : []);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load Warehouse Advanced workspace.",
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
    { key: "batches" as const, label: "Batches & Lots", count: batches.length || undefined },
    { key: "bins" as const, label: "Bins & Racks", count: bins.length || undefined },
    { key: "expiry" as const, label: "Expiry & FEFO/FIFO", count: alerts.length || undefined },
  ];

  return (
    <ErpListWorkspaceShell<WarehouseTab>
      title="Warehouse Advanced"
      description="Lot & batch tracking, bin/rack location control, expiry alerts, and FEFO/FIFO stock allocation."
      headerActions={
        <ErpRefreshButton refreshing={loading} onClick={() => void handleManualRefresh()} />
      }
      tabs={{
        ariaLabel: "Warehouse advanced sections",
        activeKey: tab,
        onChange: setTab,
        items: tabItems,
      }}
      feedback={feedback}
      beforeContent={
        overview ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <ErpStatCard
              label="Active Bins"
              value={formatGroupedNumber(overview.active_bins)}
            />
            <ErpStatCard
              label="Active Batches"
              value={formatGroupedNumber(overview.active_batches)}
            />
            <ErpStatCard
              label="Units Tracked"
              value={formatGroupedNumber(Number(overview.total_units_tracked))}
            />
            <ErpStatCard
              label="Expiring ≤ 30d"
              value={formatGroupedNumber(overview.expiring_soon_30d)}
              valueClassName={overview.expiring_soon_30d > 0 ? "text-warning-ink" : undefined}
            />
            <ErpStatCard
              label="Expired"
              value={formatGroupedNumber(overview.expired_batches)}
              valueClassName={overview.expired_batches > 0 ? "text-danger-ink" : undefined}
            />
            <ErpStatCard
              label="Quarantined"
              value={formatGroupedNumber(overview.quarantined_batches)}
              valueClassName={overview.quarantined_batches > 0 ? "text-warning-ink" : undefined}
            />
          </div>
        ) : null
      }
      loading={loading}
      loadingMessage="Loading Warehouse Advanced workspace..."
      className="space-y-6"
    >
      {tab === "batches" ? (
        <BatchesTab
          batches={batches}
          bins={bins}
          products={products}
          branches={branches}
          defaultBranchId={defaultBranchId}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      ) : tab === "bins" ? (
        <BinsTab
          bins={bins}
          branches={branches}
          defaultBranchId={defaultBranchId}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      ) : (
        <ExpiryAlertsTab
          alerts={alerts}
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
