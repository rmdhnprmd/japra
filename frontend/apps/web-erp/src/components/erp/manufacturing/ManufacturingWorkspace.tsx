"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ManufacturingBomRecord,
  ManufacturingWorkOrdersOverviewResponse,
  ProductDto,
} from "@japra/api-contract";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import { fetchManufacturingBoms, fetchWorkOrders } from "@/lib/workspace/client/manufacturingClient";
import { BomCatalogTab } from "./BomCatalogTab";
import { WorkOrdersTab } from "./WorkOrdersTab";

export function ManufacturingWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const [tab, setTab] = useState<"work_orders" | "boms">("work_orders");
  const [overview, setOverview] = useState<ManufacturingWorkOrdersOverviewResponse | null>(null);
  const [boms, setBoms] = useState<ManufacturingBomRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branches = (context?.organization.business_units ?? []).flatMap((u) =>
    u.branches.map((b) => ({ id: b.id, name: `${u.name} — ${b.name}` })),
  );
  const activeBranch = selectedScope && selectedScope !== "ALL" ? selectedScope : undefined;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [woRes, bomRes, prodRes] = await Promise.all([
        fetchWorkOrders(activeBranch),
        fetchManufacturingBoms(activeBranch),
        fetchInventoryProducts({ branch_id: activeBranch }),
      ]);
      setOverview(woRes);
      setBoms(bomRes.boms);
      setProducts(prodRes.ok ? prodRes.data.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Manufacturing workspace.");
    } finally {
      setLoading(false);
    }
  }, [activeBranch]);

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
          <h1 className="text-2xl font-semibold text-slate-900">BOM &amp; Manufacturing Light</h1>
          <p className="text-sm text-slate-500">
            Manage Bills of Materials, Production Work Orders, raw material WIP issue, and Finished Goods costing.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("work_orders")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "work_orders" ? "bg-slate-900 text-white" : "text-slate-600"}`}
          >
            Work Orders
          </button>
          <button
            type="button"
            onClick={() => setTab("boms")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "boms" ? "bg-slate-900 text-white" : "text-slate-600"}`}
          >
            Bills of Materials
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      {overview && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            { label: "Active BOMs", value: overview.summary.active_boms },
            { label: "Draft WOs", value: overview.summary.draft_orders },
            { label: "Released WOs", value: overview.summary.released_orders },
            { label: "In Progress", value: overview.summary.in_progress_orders },
            { label: "Completed", value: overview.summary.completed_orders },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">{kpi.label}</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading Manufacturing data...
        </div>
      ) : tab === "work_orders" ? (
        <WorkOrdersTab
          workOrders={overview?.work_orders ?? []}
          activeBoms={boms.filter((b) => b.status === "ACTIVE")}
          onRefresh={handleRefresh}
          onError={(m) => setError(m)}
        />
      ) : (
        <BomCatalogTab
          boms={boms}
          products={products}
          branches={branches}
          defaultBranchId={activeBranch ?? branches[0]?.id ?? ""}
          onRefresh={handleRefresh}
          onError={(m) => setError(m)}
        />
      )}
    </div>
  );
}
