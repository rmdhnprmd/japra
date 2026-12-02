"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  SalesChannelOrderStatus,
  SalesChannelsOverviewResponse,
} from "@japra/api-contract";
import {
  fetchSalesChannelsOverview,
  resolveUnmappedChannelOrder,
  updateSalesChannelConnection,
} from "@/lib/workspace/client/salesChannelsClient";

const STATUS_BADGE: Record<SalesChannelOrderStatus, string> = {
  ORDER_SYNCED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  UNMAPPED_SKU_HOLD: "bg-amber-50 text-amber-800 border-amber-200",
  OUT_OF_STOCK_CONFLICT: "bg-rose-50 text-rose-700 border-rose-200",
  SHIPPED: "bg-sky-50 text-sky-700 border-sky-200",
  PAYOUT_SETTLED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  DISPUTED: "bg-orange-50 text-orange-800 border-orange-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

export function SalesChannelsView() {
  const [data, setData] = useState<SalesChannelsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSalesChannelsOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Sales Channels overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleAdjustBuffer = async (connectionId: string, nextBuffer: number) => {
    setBusyId(connectionId);
    setNotice(null);
    try {
      await updateSalesChannelConnection(connectionId, { buffer_qty: Math.max(0, nextBuffer) });
      setNotice("Safety buffer updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update safety buffer.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveOrder = async (orderId: string) => {
    setBusyId(orderId);
    setNotice(null);
    try {
      const res = await resolveUnmappedChannelOrder(orderId);
      setNotice(`Order transitioned to ${res.status}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resolve unmapped order.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Sales Channels &amp; Omnichannel Sync</h1>
          <p className="text-sm text-slate-600">
            Shopee, Tokopedia, and TikTok Shop connections, safety stock buffer, SKU mapping, and settlement queue.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading channels...</div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <MetricCard label="Connected Stores" value={data.summary.connected_count} />
            <MetricCard label="Mapped SKUs" value={data.summary.mapping_count} />
            <MetricCard label="Unmapped SKU Hold" value={data.summary.unmapped_hold_orders} />
            <MetricCard label="OOS Conflicts" value={data.summary.oos_conflict_orders} />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Connected Marketplace Stores</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Provider</th>
                    <th className="py-2 pr-4">Shop ID</th>
                    <th className="py-2 pr-4">Branch</th>
                    <th className="py-2 pr-4">Safety Buffer</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.connections.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No marketplace store connected yet.
                      </td>
                    </tr>
                  ) : (
                    data.connections.map((conn) => (
                      <tr key={conn.id}>
                        <td className="py-2 pr-4 font-medium text-slate-900">{conn.provider}</td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-700">{conn.external_shop_id}</td>
                        <td className="py-2 pr-4 text-slate-700">{conn.branch_name ?? conn.branch_id}</td>
                        <td className="py-2 pr-4">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === conn.id || conn.buffer_qty <= 0}
                              onClick={() => void handleAdjustBuffer(conn.id, conn.buffer_qty - 1)}
                              className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50 disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="min-w-[2rem] text-center font-mono">{conn.buffer_qty}</span>
                            <button
                              type="button"
                              disabled={busyId === conn.id}
                              onClick={() => void handleAdjustBuffer(conn.id, conn.buffer_qty + 1)}
                              className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-2 text-xs font-medium text-slate-700">{conn.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Marketplace Orders &amp; Settlement Queue</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">External Order</th>
                    <th className="py-2 pr-4">Provider</th>
                    <th className="py-2 pr-4">Gross</th>
                    <th className="py-2 pr-4">Net Settlement</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-500">
                        No marketplace orders synced yet.
                      </td>
                    </tr>
                  ) : (
                    data.orders.map((order) => (
                      <tr key={order.id}>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-900">{order.external_order_id}</td>
                        <td className="py-2 pr-4 text-slate-700">{order.provider}</td>
                        <td className="py-2 pr-4 font-mono text-xs">{order.gross_amount}</td>
                        <td className="py-2 pr-4 font-mono text-xs">{order.net_settlement_amount}</td>
                        <td className="py-2 pr-4">
                          <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[order.status]}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="py-2">
                          {order.status === "UNMAPPED_SKU_HOLD" && (
                            <button
                              type="button"
                              disabled={busyId === order.id}
                              onClick={() => void handleResolveOrder(order.id)}
                              className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                            >
                              Re-check Mapping
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
    </div>
  );
}
