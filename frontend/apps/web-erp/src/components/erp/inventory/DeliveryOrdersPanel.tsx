"use client";

import type { CreditNoteDto, DeliveryOrderDto, SalesOrderDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface DeliveryOrdersPanelProps {
  deliveryOrders: DeliveryOrderDto[];
  deliverableSos: SalesOrderDto[];
  pendingReturnNotes: CreditNoteDto[];
  canDispatch: boolean;
  canReceiveReturn: boolean;
  submitting: boolean;
  onDispatch: (payload: {
    sales_order_id: string;
    courier_name?: string;
    tracking_number?: string;
    notes?: string;
    resolution_mode: "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";
    lines?: Array<{ sales_order_line_id: string; qty: number }>;
  }) => Promise<boolean>;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function DeliveryOrdersPanel({
  deliveryOrders,
  deliverableSos,
  pendingReturnNotes,
  canDispatch,
  canReceiveReturn,
  submitting,
  onDispatch,
  onReceiveReturn,
}: DeliveryOrdersPanelProps) {
  const [selectedSoId, setSelectedSoId] = useState("");
  const [resolutionMode, setResolutionMode] = useState<"NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER">("NORMAL");
  const [courier, setCourier] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lineQtys, setLineQtys] = useState<Record<string, string>>({});

  const selectedSo = deliverableSos.find((so) => so.id === selectedSoId) ?? null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedSo) return;

    const lines = selectedSo.lines
      .filter((l) => l.remaining_qty > 0)
      .map((l) => ({
        sales_order_line_id: l.id,
        qty: Number(lineQtys[l.id] ?? l.remaining_qty) || l.remaining_qty,
      }));

    const ok = await onDispatch({
      sales_order_id: selectedSo.id,
      courier_name: courier.trim() || undefined,
      tracking_number: trackingNo.trim() || undefined,
      notes: notes.trim() || undefined,
      resolution_mode: resolutionMode,
      lines: lines.length > 0 ? lines : undefined,
    });

    if (ok) {
      setCourier("");
      setTrackingNo("");
      setNotes("");
      setLineQtys({});
      setSelectedSoId("");
    }
  }

  return (
    <div className="space-y-6">
      {canDispatch ? (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Dispatch Outbound Delivery Order (DO)</h2>
          <p className="mt-0.5 text-xs text-muted">
            Releasing physical inventory deducts Moving Average COGS and enforces anti-self-dispatch (maker of SO cannot dispatch).
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              required
              value={selectedSoId}
              onChange={(e) => setSelectedSoId(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink lg:col-span-2"
            >
              <option value="">Select Confirmed / Partial Sales Order...</option>
              {deliverableSos.map((so) => (
                <option key={so.id} value={so.id}>
                  {so.so_number} — {so.customer_name} ({so.status})
                </option>
              ))}
            </select>

            <select
              value={resolutionMode}
              onChange={(e) => setResolutionMode(e.target.value as "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER")}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            >
              <option value="NORMAL">Normal Full Dispatch</option>
              <option value="PARTIAL_DELIVERY">Partial Delivery (OOS Split)</option>
              <option value="HOLD_ORDER">Hold Order (On Backorder)</option>
            </select>

            <input
              type="text"
              placeholder="Courier (e.g. JNE Cargo)"
              value={courier}
              onChange={(e) => setCourier(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
            <input
              type="text"
              placeholder="Tracking / Resi Number"
              value={trackingNo}
              onChange={(e) => setTrackingNo(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
            <input
              type="text"
              placeholder="Dispatch notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink sm:col-span-2 lg:col-span-3"
            />
          </div>

          {selectedSo ? (
            <div className="mt-3 space-y-2 rounded-xl border border-line bg-bg/60 p-3">
              <p className="font-mono text-[11px] font-semibold uppercase text-muted">
                Lines to Dispatch ({selectedSo.so_number})
              </p>
              {selectedSo.lines
                .filter((l) => l.remaining_qty > 0)
                .map((line) => (
                  <div key={line.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <span className="font-mono text-accent">{line.sku}</span> {line.product_name} (Remaining:{" "}
                      {line.remaining_qty} {line.uom_name})
                    </span>
                    <input
                      type="number"
                      min="0.01"
                      max={line.remaining_qty}
                      step="0.01"
                      value={lineQtys[line.id] ?? String(line.remaining_qty)}
                      onChange={(e) => setLineQtys((prev) => ({ ...prev, [line.id]: e.target.value }))}
                      className="w-28 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-right font-mono text-xs text-ink"
                    />
                  </div>
                ))}
            </div>
          ) : null}

          <div className="mt-3">
            <button
              type="submit"
              disabled={submitting || !selectedSo}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Processing..." : resolutionMode === "HOLD_ORDER" ? "Put DO On Hold" : "Dispatch Delivery Order"}
            </button>
          </div>
        </form>
      ) : null}

      {canReceiveReturn && pendingReturnNotes.length > 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-ink">Approved Sales Returns Awaiting Warehouse Receipt</h3>
          <div className="mt-3 space-y-2">
            {pendingReturnNotes.map((cn) => (
              <div key={cn.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3 py-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-accent">{cn.cn_number}</span> · {cn.customer_name} · Invoice{" "}
                  {cn.invoice_number}
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onReceiveReturn(cn.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Confirm Return Stock Receipt
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {deliveryOrders.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          No Outbound Delivery Orders recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {deliveryOrders.map((doItem) => (
            <div key={doItem.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">{doItem.do_number}</p>
                  <p className="text-xs font-medium text-ink">
                    SO: {doItem.so_number ?? "—"} · {doItem.customer_name ?? "Customer"} · {doItem.branch_name ?? "Branch"}
                  </p>
                  <p className="text-[11px] text-muted">
                    {formatDateTimeId(doItem.dispatched_at ?? doItem.created_at)}
                    {doItem.dispatched_by_name ? ` by ${doItem.dispatched_by_name}` : ""}
                    {doItem.courier_name ? ` · Courier: ${doItem.courier_name}` : ""}
                    {doItem.tracking_number ? ` (${doItem.tracking_number})` : ""}
                  </p>
                </div>
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {doItem.status}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs">
                {doItem.lines.map((line) => (
                  <div key={line.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/50 px-3 py-1.5">
                    <span>
                      <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      Requested: {line.requested_qty} · Dispatched: {line.dispatched_qty} · Backorder: {line.backorder_qty}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

