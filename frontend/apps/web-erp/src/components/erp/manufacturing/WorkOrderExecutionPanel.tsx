"use client";

import { useState } from "react";
import type { ManufacturingWorkOrderDetailRecord } from "@japra/api-contract";
import {
  consumeWorkOrderMaterials,
  receiveWorkOrderOutput,
} from "@/lib/workspace/client/manufacturingClient";

interface Props {
  workOrder: ManufacturingWorkOrderDetailRecord;
  onUpdated: (wo: ManufacturingWorkOrderDetailRecord, msg: string) => void;
  onError: (msg: string) => void;
  onClose: () => void;
}

const fmtIdr = (v: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);

export function WorkOrderExecutionPanel({ workOrder, onUpdated, onError, onClose }: Props) {
  const [goodQty, setGoodQty] = useState(String(Math.max(0, workOrder.planned_qty - workOrder.completed_qty)));
  const [scrapQty, setScrapQty] = useState("0");
  const [completeNow, setCompleteNow] = useState(true);
  const [busy, setBusy] = useState(false);

  const canOperate = workOrder.status === "RELEASED" || workOrder.status === "IN_PROGRESS";

  const handleConsumeRemaining = async () => {
    const lines = workOrder.required_materials
      .filter((m) => m.remaining_qty > 0)
      .map((m) => ({ component_product_id: m.component_product_id, qty: m.remaining_qty }));

    if (lines.length === 0) {
      onError("All required BOM materials have already been consumed.");
      return;
    }

    setBusy(true);
    try {
      const res = await consumeWorkOrderMaterials(workOrder.id, lines);
      onUpdated(res.work_order, `Raw materials consumed & WIP journal posted (${res.journal_entry_id ?? "OK"}).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to consume raw materials.");
    } finally {
      setBusy(false);
    }
  };

  const handleReceiveOutput = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await receiveWorkOrderOutput(workOrder.id, {
        good_qty: Number(goodQty) || 0,
        scrap_qty: Number(scrapQty) || 0,
        complete_work_order: completeNow,
      });
      onUpdated(
        res.work_order,
        `Finished goods received at ${fmtIdr(res.unit_cost)}/unit & costing journal posted.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to receive finished goods.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {workOrder.wo_number} — {workOrder.finished_product_name}
          </h3>
          <p className="text-xs text-slate-500">
            BOM {workOrder.bom_code} · Planned {workOrder.planned_qty} · Completed {workOrder.completed_qty} · Scrap {workOrder.scrap_qty}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-[11px] uppercase text-slate-500">Material WIP</p>
          <p className="text-sm font-semibold text-slate-900">{fmtIdr(workOrder.total_material_cost)}</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-[11px] uppercase text-slate-500">Overhead + Labor</p>
          <p className="text-sm font-semibold text-slate-900">
            {fmtIdr(workOrder.total_overhead_cost + workOrder.total_labor_cost)}
          </p>
        </div>
        <div className="rounded-lg bg-emerald-50 p-3">
          <p className="text-[11px] uppercase text-emerald-700">FG Cost Capitalized</p>
          <p className="text-sm font-semibold text-emerald-900">{fmtIdr(workOrder.total_fg_cost)}</p>
        </div>
        <div className="rounded-lg bg-rose-50 p-3">
          <p className="text-[11px] uppercase text-rose-700">Scrap Expense</p>
          <p className="text-sm font-semibold text-rose-900">{fmtIdr(workOrder.total_scrap_cost)}</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Required Raw Materials</h4>
          {canOperate && (
            <button
              type="button"
              disabled={busy}
              onClick={handleConsumeRemaining}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Issue Remaining Materials to WIP
            </button>
          )}
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2">Component</th>
                <th className="px-3 py-2 text-right">Expected</th>
                <th className="px-3 py-2 text-right">Consumed</th>
                <th className="px-3 py-2 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workOrder.required_materials.map((m) => (
                <tr key={m.component_product_id}>
                  <td className="px-3 py-2 font-medium text-slate-800">
                    {m.component_sku} — {m.component_name}
                  </td>
                  <td className="px-3 py-2 text-right">{m.expected_qty}</td>
                  <td className="px-3 py-2 text-right">{m.consumed_qty}</td>
                  <td className="px-3 py-2 text-right font-semibold">{m.remaining_qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {canOperate && (
        <form onSubmit={handleReceiveOutput} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">Receive Finished Goods & Costing</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs text-slate-600">
              Good Qty
              <input
                type="number"
                step="0.01"
                min="0"
                value={goodQty}
                onChange={(e) => setGoodQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                required
              />
            </label>
            <label className="text-xs text-slate-600">
              Scrap Qty
              <input
                type="number"
                step="0.01"
                min="0"
                value={scrapQty}
                onChange={(e) => setScrapQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={completeNow}
                onChange={(e) => setCompleteNow(e.target.checked)}
              />
              Mark Work Order Completed
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Post FG Receipt & Costing Journal
          </button>
        </form>
      )}
    </section>
  );
}
