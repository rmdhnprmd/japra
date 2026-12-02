"use client";

import { useState } from "react";
import type {
  ManufacturingBomRecord,
  ManufacturingWorkOrderDetailRecord,
  ManufacturingWorkOrderRecord,
  ManufacturingWorkOrderStatus,
} from "@japra/api-contract";
import {
  cancelWorkOrder,
  createWorkOrder,
  fetchWorkOrderDetail,
  releaseWorkOrder,
} from "@/lib/workspace/client/manufacturingClient";
import { WorkOrderExecutionPanel } from "./WorkOrderExecutionPanel";

const STATUS_STYLE: Record<ManufacturingWorkOrderStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  RELEASED: "bg-sky-50 text-sky-700 border-sky-200",
  IN_PROGRESS: "bg-amber-50 text-amber-800 border-amber-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

interface Props {
  workOrders: ManufacturingWorkOrderRecord[];
  activeBoms: ManufacturingBomRecord[];
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function WorkOrdersTab({ workOrders, activeBoms, onRefresh, onError }: Props) {
  const [bomId, setBomId] = useState(activeBoms[0]?.id || "");
  const [plannedQty, setPlannedQty] = useState("10");
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedWo, setSelectedWo] = useState<ManufacturingWorkOrderDetailRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBomId = bomId || activeBoms[0]?.id;
    if (!targetBomId) {
      onError("Create an ACTIVE BOM first before creating a Work Order.");
      return;
    }
    setBusyId("create");
    try {
      const res = await createWorkOrder({
        bom_id: targetBomId,
        planned_qty: Number(plannedQty) || 1,
        scheduled_date: scheduledDate,
      });
      setSelectedWo(res.work_order);
      await onRefresh(`Work Order ${res.work_order.wo_number} created.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create Work Order.");
    } finally {
      setBusyId(null);
    }
  };

  const openDetail = async (woId: string) => {
    setBusyId(woId);
    try {
      const res = await fetchWorkOrderDetail(woId);
      setSelectedWo(res.work_order);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to load Work Order detail.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTransition = async (woId: string, kind: "release" | "cancel") => {
    setBusyId(woId);
    try {
      const res = kind === "release" ? await releaseWorkOrder(woId) : await cancelWorkOrder(woId);
      if (selectedWo?.id === woId) {
        setSelectedWo(res.work_order);
      }
      await onRefresh(`Work Order ${res.work_order.wo_number} ${kind === "release" ? "released" : "cancelled"}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to transition Work Order.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[200px] text-xs text-slate-600">
          Active BOM
          <select
            value={bomId || activeBoms[0]?.id || ""}
            onChange={(e) => setBomId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            {activeBoms.length === 0 ? (
              <option value="">No ACTIVE BOM available</option>
            ) : (
              activeBoms.map((b) => (
                <option key={b.id} value={b.id}>{b.bom_code} v{b.version} — {b.finished_product_name}</option>
              ))
            )}
          </select>
        </label>
        <label className="w-32 text-xs text-slate-600">
          Planned Qty
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={plannedQty}
            onChange={(e) => setPlannedQty(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            required
          />
        </label>
        <label className="w-40 text-xs text-slate-600">
          Scheduled Date
          <input
            type="date"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </label>
        <button
          type="submit"
          disabled={busyId === "create" || activeBoms.length === 0}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Create Work Order
        </button>
      </form>

      {selectedWo && (
        <WorkOrderExecutionPanel
          workOrder={selectedWo}
          onUpdated={async (wo, msg) => {
            setSelectedWo(wo);
            await onRefresh(msg);
          }}
          onError={onError}
          onClose={() => setSelectedWo(null)}
        />
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3">Work Order</th>
              <th className="px-4 py-3">Finished Product</th>
              <th className="px-4 py-3 text-right">Planned / Done</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {workOrders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No Work Orders yet.</td>
              </tr>
            ) : (
              workOrders.map((wo) => (
                <tr key={wo.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {wo.wo_number}
                    <div className="font-normal text-slate-500">{wo.bom_code} · {wo.scheduled_date}</div>
                  </td>
                  <td className="px-4 py-3">{wo.finished_product_sku} — {wo.finished_product_name}</td>
                  <td className="px-4 py-3 text-right">
                    {wo.planned_qty} / <span className="font-semibold text-emerald-700">{wo.completed_qty}</span>
                    {wo.scrap_qty > 0 && <span className="ml-1 text-rose-600">({wo.scrap_qty} scrap)</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2 py-0.5 font-medium ${STATUS_STYLE[wo.status]}`}>
                      {wo.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {wo.status === "DRAFT" && (
                      <button
                        type="button"
                        disabled={busyId === wo.id}
                        onClick={() => handleTransition(wo.id, "release")}
                        className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"
                      >
                        Release
                      </button>
                    )}
                    {(wo.status === "DRAFT" || wo.status === "RELEASED") && (
                      <button
                        type="button"
                        disabled={busyId === wo.id}
                        onClick={() => handleTransition(wo.id, "cancel")}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === wo.id}
                      onClick={() => openDetail(wo.id)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      Inspect / Execute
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
