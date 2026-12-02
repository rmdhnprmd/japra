"use client";

import { useState } from "react";
import type { WarehouseBinRecord } from "@japra/api-contract";
import { createWarehouseBin, updateWarehouseBin } from "@/lib/workspace/client/warehouseAdvancedClient";

interface BinsTabProps {
  bins: WarehouseBinRecord[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function BinsTab({ bins, branches, defaultBranchId, onRefresh, onError }: BinsTabProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [binCode, setBinCode] = useState("");
  const [name, setName] = useState("");
  const [zone, setZone] = useState("");
  const [aisle, setAisle] = useState("");
  const [rack, setRack] = useState("");
  const [level, setLevel] = useState("");
  const [capacityQty, setCapacityQty] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !binCode.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await createWarehouseBin({
        branch_id: branchId,
        bin_code: binCode.trim().toUpperCase(),
        name: name.trim(),
        zone: zone.trim() || undefined,
        aisle: aisle.trim() || undefined,
        rack: rack.trim() || undefined,
        level: level.trim() || undefined,
        capacity_qty: capacityQty ? Number(capacityQty) : undefined,
      });
      setBinCode("");
      setName("");
      setZone("");
      setAisle("");
      setRack("");
      setLevel("");
      setCapacityQty("");
      await onRefresh("Warehouse bin created.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create bin.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (bin: WarehouseBinRecord) => {
    try {
      await updateWarehouseBin(bin.id, { is_active: !bin.is_active });
      await onRefresh(`Bin ${bin.bin_code} ${bin.is_active ? "deactivated" : "activated"}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to update bin.");
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Create Bin / Rack Location</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} required className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <input value={binCode} onChange={(e) => setBinCode(e.target.value)} placeholder="Bin code (e.g. A1-R2-L1)" required className="rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Location name" required className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Zone (e.g. COLD, DRY)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase" />
          <input value={aisle} onChange={(e) => setAisle(e.target.value)} placeholder="Aisle" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input value={rack} onChange={(e) => setRack(e.target.value)} placeholder="Rack" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input value={level} onChange={(e) => setLevel(e.target.value)} placeholder="Level" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <input type="number" min="0" value={capacityQty} onChange={(e) => setCapacityQty(e.target.value)} placeholder="Capacity" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button type="submit" disabled={saving} className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {saving ? "Saving..." : "Add Bin"}
            </button>
          </div>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Bin Code</th>
              <th className="px-4 py-3">Name &amp; Branch</th>
              <th className="px-4 py-3">Zone / Coordinates</th>
              <th className="px-4 py-3 text-right">Active Batches</th>
              <th className="px-4 py-3 text-right">Units Stored</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bins.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No warehouse bins configured yet.</td></tr>
            ) : (
              bins.map((bin) => (
                <tr key={bin.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{bin.bin_code}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{bin.name}</div>
                    <div className="text-xs text-slate-500">{bin.branch_name ?? "—"}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {[bin.zone, bin.aisle, bin.rack, bin.level].filter(Boolean).join(" / ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{bin.active_batch_count ?? 0}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {Number(bin.total_qty_on_hand ?? 0).toLocaleString("id-ID")}
                    {bin.capacity_qty ? ` / ${Number(bin.capacity_qty).toLocaleString("id-ID")}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${bin.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                      {bin.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleToggle(bin)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {bin.is_active ? "Deactivate" : "Activate"}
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
