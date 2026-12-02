"use client";

import { useState } from "react";
import type { ManufacturingBomRecord, ProductDto } from "@japra/api-contract";
import { createManufacturingBom, updateManufacturingBom } from "@/lib/workspace/client/manufacturingClient";

interface BranchOption {
  id: string;
  name: string;
}

interface Props {
  boms: ManufacturingBomRecord[];
  products: ProductDto[];
  branches: BranchOption[];
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function BomCatalogTab({ boms, products, branches, defaultBranchId, onRefresh, onError }: Props) {
  const [branchId, setBranchId] = useState(defaultBranchId || branches[0]?.id || "");
  const [bomCode, setBomCode] = useState("");
  const [name, setName] = useState("");
  const [finishedProductId, setFinishedProductId] = useState(products[0]?.id || "");
  const [outputQty, setOutputQty] = useState("1");
  const [overheadCost, setOverheadCost] = useState("0");
  const [laborCost, setLaborCost] = useState("0");
  const [componentProductId, setComponentProductId] = useState(products[1]?.id || products[0]?.id || "");
  const [componentQty, setComponentQty] = useState("1");
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !finishedProductId || !componentProductId) {
      onError("Select branch, finished product, and at least one raw material.");
      return;
    }
    setBusy(true);
    try {
      await createManufacturingBom({
        branch_id: branchId,
        bom_code: bomCode,
        name,
        finished_product_id: finishedProductId,
        output_qty: Number(outputQty) || 1,
        standard_overhead_cost: Number(overheadCost) || 0,
        standard_labor_cost: Number(laborCost) || 0,
        items: [{ component_product_id: componentProductId, qty_required: Number(componentQty) || 1 }],
      });
      setBomCode("");
      setName("");
      await onRefresh("Bill of Materials created.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create BOM.");
    } finally {
      setBusy(false);
    }
  };

  const toggleArchive = async (bom: ManufacturingBomRecord) => {
    setBusy(true);
    try {
      const nextStatus = bom.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
      await updateManufacturingBom(bom.id, { status: nextStatus });
      await onRefresh(`BOM ${bom.bom_code} set to ${nextStatus}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to update BOM status.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">New Bill of Materials (BOM)</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <input value={bomCode} onChange={(e) => setBomCode(e.target.value)} placeholder="BOM Code (e.g. BOM-001)" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Recipe Name" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <select value={finishedProductId} onChange={(e) => setFinishedProductId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
            <option value="">Finished Product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
            ))}
          </select>
          <input type="number" step="0.01" min="0.01" value={outputQty} onChange={(e) => setOutputQty(e.target.value)} placeholder="Output Qty" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min="0" value={overheadCost} onChange={(e) => setOverheadCost(e.target.value)} placeholder="Overhead (IDR)" className="rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            <input type="number" min="0" value={laborCost} onChange={(e) => setLaborCost(e.target.value)} placeholder="Labor (IDR)" className="rounded-lg border border-slate-300 px-2 py-2 text-xs" />
          </div>
          <select value={componentProductId} onChange={(e) => setComponentProductId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2">
            <option value="">Primary Raw Material Component</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
            ))}
          </select>
          <input type="number" step="0.01" min="0.01" value={componentQty} onChange={(e) => setComponentQty(e.target.value)} placeholder="Qty Required" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
        </div>
        <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          Create BOM
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3">BOM Code</th>
              <th className="px-4 py-3">Finished Product</th>
              <th className="px-4 py-3">Components</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {boms.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No Bills of Materials yet.</td>
              </tr>
            ) : (
              boms.map((bom) => (
                <tr key={bom.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {bom.bom_code} <span className="text-slate-400">v{bom.version}</span>
                    <div className="font-normal text-slate-500">{bom.name}</div>
                  </td>
                  <td className="px-4 py-3">
                    {bom.finished_product_sku} — {bom.finished_product_name}
                    <div className="text-slate-500">Yield: {bom.output_qty}</div>
                  </td>
                  <td className="px-4 py-3">
                    {bom.items.map((it) => (
                      <div key={it.id}>{it.component_sku} × {it.qty_required}</div>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium">{bom.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleArchive(bom)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      {bom.status === "ACTIVE" ? "Archive" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
