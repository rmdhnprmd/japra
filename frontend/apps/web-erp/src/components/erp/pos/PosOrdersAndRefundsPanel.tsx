"use client";

import type {
  PosOrderDto,
  PosRefundDto,
  PosReturnCondition,
  PosShiftDto,
} from "@japra/api-contract";
import { useState } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PosOrdersAndRefundsPanelProps {
  shifts: PosShiftDto[];
  orders: PosOrderDto[];
  refunds: PosRefundDto[];
  canSubmitRefund: boolean;
  submitting: boolean;
  onSubmitRefund: (payload: {
    pos_order_id: string;
    refund_method: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
    reason: string;
    lines: Array<{ pos_order_line_id: string; qty: number; return_condition: PosReturnCondition }>;
  }) => Promise<void>;
}

export function PosOrdersAndRefundsPanel({
  shifts,
  orders,
  refunds,
  canSubmitRefund,
  submitting,
  onSubmitRefund,
}: PosOrdersAndRefundsPanelProps) {
  const [selectedOrder, setSelectedOrder] = useState<PosOrderDto | null>(null);
  const [returnCondByLine, setReturnCondByLine] = useState<Record<string, PosReturnCondition>>({});
  const [refundMethod, setRefundMethod] = useState<"CASH" | "XENDIT_REFUND" | "BANK_TRANSFER">("CASH");
  const [refundReason, setRefundReason] = useState("");

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">Cashier Shift History ({shifts.length})</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Shift</th>
                <th className="px-4 py-2.5">Cashier / Mode</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Expected</th>
                <th className="px-4 py-2.5 text-right">Actual</th>
                <th className="px-4 py-2.5 text-right">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono text-ink">
                    {s.shift_number} · <span className="text-muted">{s.device_name ?? ""}</span>
                  </td>
                  <td className="px-4 py-2.5 text-ink">
                    {s.cashier_name ?? "—"}
                    {s.is_cover_shift ? (
                      <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-700">
                        COVER 12H
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{s.status}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatIdr(s.expected_closing_cash ?? 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {s.actual_closing_cash !== null && s.actual_closing_cash !== undefined
                      ? formatIdr(s.actual_closing_cash)
                      : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {s.closing_cash_variance !== null && s.closing_cash_variance !== undefined
                      ? formatIdr(s.closing_cash_variance)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">POS Orders &amp; Cross-Shift Refunds</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Receipt</th>
                <th className="px-4 py-2.5">Method</th>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-ink">
                    {o.receipt_number}
                    {o.is_voided ? (
                      <span className="ml-2 rounded bg-danger-soft px-1.5 py-0.5 text-[10px] text-danger-ink">VOID</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted">{o.payment_method}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{formatDateTimeId(o.transaction_timestamp)}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">{formatIdr(o.total_amount)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {canSubmitRefund && !o.is_voided && o.lines.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(o);
                          setRefundMethod(o.payment_method === "QRIS" ? "XENDIT_REFUND" : "CASH");
                        }}
                        className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink hover:border-accent"
                      >
                        Request Refund
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedOrder ? (
        <div className="space-y-3 rounded-2xl border border-accent/40 bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-ink">
              Cross-Shift Refund Request · {selectedOrder.receipt_number} (Tier 2 Tenant Admin Escalation)
            </h3>
            <button type="button" onClick={() => setSelectedOrder(null)} className="text-xs text-muted hover:text-ink">
              Close
            </button>
          </div>
          <div className="space-y-2">
            {selectedOrder.lines.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg p-2.5 text-xs">
                <span>
                  {l.product_name ?? l.sku} · {l.qty} {l.uom_name} ({formatIdr(l.line_total)})
                </span>
                <select
                  value={returnCondByLine[l.id] ?? "AVAILABLE_STOCK"}
                  onChange={(e) =>
                    setReturnCondByLine((prev) => ({
                      ...prev,
                      [l.id]: e.target.value as PosReturnCondition,
                    }))
                  }
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs text-ink"
                >
                  <option value="AVAILABLE_STOCK">Resellable (AVAILABLE_STOCK)</option>
                  <option value="DAMAGED_QUARANTINE">Damaged / Quarantine (DAMAGED_QUARANTINE)</option>
                </select>
              </div>
            ))}
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            <select
              value={refundMethod}
              onChange={(e) => setRefundMethod(e.target.value as "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER")}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            >
              <option value="CASH">Cash (Register Drawer)</option>
              <option value="XENDIT_REFUND">Xendit Refund (Automatic)</option>
              <option value="BANK_TRANSFER">Manual Bank Transfer</option>
            </select>
            <input
              placeholder="Refund reason required (min. 5 characters)"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
            <button
              type="button"
              disabled={submitting || refundReason.trim().length < 5}
              onClick={() => {
                void onSubmitRefund({
                  pos_order_id: selectedOrder.id,
                  refund_method: refundMethod,
                  reason: refundReason.trim(),
                  lines: selectedOrder.lines.map((l) => ({
                    pos_order_line_id: l.id,
                    qty: l.qty,
                    return_condition: returnCondByLine[l.id] ?? "AVAILABLE_STOCK",
                  })),
                });
                setSelectedOrder(null);
                setRefundReason("");
              }}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
            >
              Submit for Tenant Admin Approval
            </button>
          </div>
        </div>
      ) : null}

      {refunds.length > 0 ? (
        <section className="space-y-2">
          <h3 className="font-display text-sm font-semibold text-ink">Refund Request Status ({refunds.length})</h3>
          <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {refunds.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <span className="font-mono font-semibold text-ink">{r.refund_number}</span>
                  <span className="ml-2 text-muted">
                    Receipt {r.order?.receipt_number ?? "—"} · {r.stock_condition} · {r.refund_method}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold tabular-nums">{formatIdr(r.refund_amount)}</span>
                  <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px]">{r.status}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
