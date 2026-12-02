"use client";

import { useState } from "react";
import type {
  BatchAllocationResponse,
  BatchAllocationStrategy,
  ExpiryAlertRecord,
  ProductDto,
} from "@japra/api-contract";
import { allocateInventoryBatches } from "@/lib/workspace/client/warehouseAdvancedClient";

interface ExpiryAlertsTabProps {
  alerts: ExpiryAlertRecord[];
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

const SEVERITY_STYLE: Record<string, string> = {
  EXPIRED: "bg-rose-100 text-rose-800",
  CRITICAL_30D: "bg-amber-100 text-amber-800",
  WARNING: "bg-sky-100 text-sky-800",
};

export function ExpiryAlertsTab({
  alerts,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: ExpiryAlertsTabProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [strategy, setStrategy] = useState<BatchAllocationStrategy>("FEFO");
  const [result, setResult] = useState<BatchAllocationResponse | null>(null);
  const [running, setRunning] = useState(false);

  const runAllocation = async (dryRun: boolean) => {
    if (!branchId || !productId || Number(qty) <= 0) return;
    setRunning(true);
    try {
      const res = await allocateInventoryBatches({
        branch_id: branchId,
        product_id: productId,
        qty: Number(qty),
        strategy,
        dry_run: dryRun,
      });
      setResult(res);
      if (!dryRun) {
        await onRefresh(`${strategy} allocation executed (${res.allocations.length} batch lines deducted).`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Allocation failed.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">FEFO / FIFO Picking &amp; Allocation Engine</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-5">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
            ))}
          </select>
          <input type="number" step="0.01" min="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as BatchAllocationStrategy)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="FEFO">FEFO (Earliest Expiry)</option>
            <option value="FIFO">FIFO (Earliest Received)</option>
          </select>
          <div className="flex gap-2">
            <button type="button" disabled={running} onClick={() => void runAllocation(true)} className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50">
              Preview
            </button>
            <button type="button" disabled={running} onClick={() => void runAllocation(false)} className="w-1/2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
              Deduct
            </button>
          </div>
        </div>

        {result && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="font-semibold text-slate-800">
              {result.dry_run ? "Dry-Run Plan" : "Executed Deduction"} ({result.strategy}) — Requested {result.requested_qty}
            </div>
            <ul className="mt-2 space-y-1">
              {result.allocations.map((line) => (
                <li key={line.batch_id} className="flex justify-between text-slate-700">
                  <span>
                    <strong className="font-mono">{line.batch_number}</strong> (Bin: {line.bin_code ?? "Unassigned"}, Exp: {line.expiry_date ?? "N/A"})
                  </span>
                  <span className="tabular-nums">Pick {line.allocated_qty} → Rem {line.remaining_on_hand}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">
          Expiry Alerts (Next 90 Days &amp; Expired)
        </div>
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3">Batch #</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Branch / Bin</th>
              <th className="px-4 py-3">Expiry Date</th>
              <th className="px-4 py-3 text-right">Days Left</th>
              <th className="px-4 py-3 text-right">Qty On Hand</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {alerts.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No batches expiring within 90 days.</td></tr>
            ) : (
              alerts.map((alert) => (
                <tr key={alert.id}>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SEVERITY_STYLE[alert.severity] ?? "bg-slate-100 text-slate-700"}`}>
                      {alert.severity}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{alert.batch_number}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{alert.product_name}</div>
                    <div className="text-xs text-slate-500">{alert.product_sku}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{alert.branch_name} / {alert.bin_code ?? "Unassigned"}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">{alert.expiry_date}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{alert.days_remaining}d</td>
                  <td className="px-4 py-3 text-right tabular-nums">{Number(alert.qty_on_hand).toLocaleString("id-ID")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
