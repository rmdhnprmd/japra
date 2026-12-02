"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ExpiryAlertRecord,
  InventoryBatchRecord,
  ProductDto,
  WarehouseBinRecord,
  WarehouseOverviewDto,
} from "@japra/api-contract";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import {
  fetchExpiryAlerts,
  fetchInventoryBatches,
  fetchWarehouseBins,
  fetchWarehouseOverview,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import { BatchesTab } from "./BatchesTab";
import { BinsTab } from "./BinsTab";
import { ExpiryAlertsTab } from "./ExpiryAlertsTab";

type WarehouseTab = "batches" | "bins" | "expiry";

export function WarehouseAdvancedWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const [tab, setTab] = useState<WarehouseTab>("batches");
  const [overview, setOverview] = useState<WarehouseOverviewDto | null>(null);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([]);
  const [alerts, setAlerts] = useState<ExpiryAlertRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branches = useMemo(
    () =>
      context?.organization.business_units.flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: b.name })),
      ) ?? [],
    [context],
  );
  const activeBranchId = selectedScope && selectedScope !== "ALL" ? selectedScope : undefined;
  const defaultBranchId = activeBranchId ?? branches[0]?.id ?? "";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, binRes, batchRes, alertRes, prodRes] = await Promise.all([
        fetchWarehouseOverview(activeBranchId),
        fetchWarehouseBins(activeBranchId),
        fetchInventoryBatches({ branch_id: activeBranchId }),
        fetchExpiryAlerts(activeBranchId, 90),
        fetchInventoryProducts({ branch_id: activeBranchId }),
      ]);
      setOverview(ovRes.overview);
      setBins(binRes.bins);
      setBatches(batchRes.batches);
      setAlerts(alertRes.alerts);
      setProducts(prodRes.ok ? prodRes.data.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Warehouse Advanced workspace.");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleRefresh = async (msg: string) => {
    setNotice(msg);
    setError(null);
    await load();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Warehouse Advanced</h1>
          <p className="text-sm text-slate-500">
            Lot &amp; batch tracking, bin/rack location control, expiry alerts, and FEFO/FIFO stock allocation.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ["batches", "Batches & Lots"],
              ["bins", "Bins & Racks"],
              ["expiry", "Expiry & FEFO/FIFO"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === key ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {overview && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
          {[
            ["Active Bins", overview.active_bins.toLocaleString("id-ID")],
            ["Active Batches", overview.active_batches.toLocaleString("id-ID")],
            ["Units Tracked", Number(overview.total_units_tracked).toLocaleString("id-ID")],
            ["Expiring ≤ 30d", overview.expiring_soon_30d.toLocaleString("id-ID")],
            ["Expired", overview.expired_batches.toLocaleString("id-ID")],
            ["Quarantined", overview.quarantined_batches.toLocaleString("id-ID")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">{label}</div>
              <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      )}

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading Warehouse Advanced workspace...
        </div>
      ) : (
        <>
          {tab === "batches" && (
            <BatchesTab
              batches={batches}
              bins={bins}
              products={products}
              branches={branches}
              defaultBranchId={defaultBranchId}
              onRefresh={handleRefresh}
              onError={setError}
            />
          )}
          {tab === "bins" && (
            <BinsTab
              bins={bins}
              branches={branches}
              defaultBranchId={defaultBranchId}
              onRefresh={handleRefresh}
              onError={setError}
            />
          )}
          {tab === "expiry" && (
            <ExpiryAlertsTab
              alerts={alerts}
              products={products}
              branches={branches}
              defaultBranchId={defaultBranchId}
              onRefresh={handleRefresh}
              onError={setError}
            />
          )}
        </>
      )}
    </div>
  );
}
