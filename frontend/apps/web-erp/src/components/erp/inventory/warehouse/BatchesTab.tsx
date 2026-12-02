"use client";

import { useState } from "react";
import type { InventoryBatchRecord, ProductDto, WarehouseBinRecord } from "@japra/api-contract";
import {
  receiveInventoryBatch,
  transferBatchBin,
  updateBatchStatus,
} from "@/lib/workspace/client/warehouseAdvancedClient";

interface BatchesTabProps {
  batches: InventoryBatchRecord[];
  bins: WarehouseBinRecord[];
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  QUARANTINE: "bg-amber-50 text-amber-700",
  EXPIRED: "bg-rose-50 text-rose-700",
  DEPLETED: "bg-slate-100 text-slate-600",
};

export function BatchesTab({
  batches,
  bins,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: BatchesTabProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [productId, setProductId] = useState("");
  const [binId, setBinId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [qty, setQty] = useState("10");
  const [unitCost, setUnitCost] = useState("0");
  const [saving, setSaving] = useState(false);

  const branchBins = bins.filter((b) => b.is_active && (!branchId || b.branch_id === branchId));

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !productId || !batchNumber.trim()) return;
    setSaving(true);
    try {
      await receiveInventoryBatch({
        branch_id: branchId,
        product_id: productId,
        bin_id: binId || undefined,
        batch_number: batchNumber.trim().toUpperCase(),
        expiry_date: expiryDate || undefined,
        qty: Number(qty),
        unit_cost: Number(unitCost) || 0,
      });
      setBatchNumber("");
      setExpiryDate("");
      setQty("10");
      await onRefresh("Batch received into warehouse stock.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to receive batch.");
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (batch: InventoryBatchRecord, toBinId: string) => {
    if (!toBinId || toBinId === batch.bin_id) return;
    try {
      await transferBatchBin(batch.id, { to_bin_id: toBinId });
      await onRefresh(`Batch ${batch.batch_number} transferred to new bin.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Bin transfer failed.");
    }
  };

  const handleStatusToggle = async (batch: InventoryBatchRecord) => {
    const nextStatus = batch.status === "QUARANTINE" ? "ACTIVE" : "QUARANTINE";
    try {
      await updateBatchStatus(batch.id, { status: nextStatus });
      await onRefresh(`Batch ${batch.batch_number} marked ${nextStatus}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Status update failed.");
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleReceive} className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Receive Lot / Batch</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} required className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} required className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
            ))}
          </select>
          <select value={binId} onChange={(e) => setBinId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Unassigned bin</option>
            {branchBins.map((bin) => (
              <option key={bin.id} value={bin.id}>{bin.bin_code} — {bin.name}</option>
            ))}
          </select>
          <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="Batch / Lot # (e.g. LOT-2612)" required className="rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase" />
          <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} aria-label="Expiry date" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input type="number" step="0.01" min="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" required className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input type="number" step="100" min="0" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} placeholder="Unit cost (IDR)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {saving ? "Receiving..." : "Receive Batch"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Batch #</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Branch / Bin</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3 text-right">On Hand</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {batches.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No inventory batches tracked yet.</td></tr>
            ) : (
              batches.map((batch) => {
                const sameBranchBins = bins.filter((b) => b.is_active && b.branch_id === batch.branch_id);
                return (
                  <tr key={batch.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{batch.batch_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{batch.product_name}</div>
                      <div className="text-xs text-slate-500">{batch.product_sku}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-slate-500">{batch.branch_name}</div>
                      <select
                        value={batch.bin_id ?? ""}
                        onChange={(e) => void handleTransfer(batch, e.target.value)}
                        className="mt-1 rounded border border-slate-200 px-2 py-1 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {sameBranchBins.map((b) => (
                          <option key={b.id} value={b.id}>{b.bin_code}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-700">{batch.expiry_date ?? "Non-expiring"}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{Number(batch.qty_on_hand).toLocaleString("id-ID")}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[batch.status] ?? "bg-slate-100 text-slate-600"}`}>
                        {batch.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {batch.status !== "DEPLETED" && (
                        <button
                          type="button"
                          onClick={() => void handleStatusToggle(batch)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {batch.status === "QUARANTINE" ? "Release" : "Quarantine"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
