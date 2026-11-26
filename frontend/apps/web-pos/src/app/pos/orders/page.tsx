"use client";

import type { PosReturnCondition } from "@japra/api-contract";
import { PosAppShell } from "@/components/pos/PosAppShell";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import { submitCrossShiftRefundOnline } from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { Printer, RotateCcw, ShieldOff } from "lucide-react";
import { useMemo, useState } from "react";

export default function PosOrdersPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const [search, setSearch] = useState("");
  const [voidTarget, setVoidTarget] = useState<OfflineOrderRecord | null>(null);
  const [managerPin, setManagerPin] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [refundTarget, setRefundTarget] = useState<OfflineOrderRecord | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<"CASH" | "XENDIT_REFUND" | "BANK_TRANSFER">("CASH");
  const [condByLine, setCondByLine] = useState<Record<string, PosReturnCondition>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pos.shiftOrders;
    return pos.shiftOrders.filter((o) => o.receipt_number.toLowerCase().includes(q));
  }, [pos.shiftOrders, search]);

  async function handleVoid() {
    if (!voidTarget) return;
    setError(null);
    const res = await pos.voidOrder(voidTarget, managerPin.trim(), voidReason.trim());
    if (!res.ok) {
      setError(res.message ?? "Void ditolak.");
      return;
    }
    setNotice(`Struk ${voidTarget.receipt_number} berhasil di-void.`);
    setVoidTarget(null);
    setManagerPin("");
    setVoidReason("");
  }

  async function handleRefund() {
    if (!refundTarget) return;
    setError(null);
    const res = await submitCrossShiftRefundOnline(pos.credentials, {
      pos_order_id: refundTarget.id,
      refund_method: refundMethod,
      reason: refundReason.trim(),
      lines: refundTarget.lines.map((l) => ({
        pos_order_line_id: l.id,
        qty: l.qty,
        return_condition: condByLine[l.id] ?? "AVAILABLE_STOCK",
      })),
    });
    if (!res.ok) {
      setError(res.data.user_message ?? res.data.message ?? "Pengajuan retur ditolak.");
      return;
    }
    setNotice(`Retur ${res.data.data.refund_number} dikirim ke Approval TA.`);
    setRefundTarget(null);
    setRefundReason("");
  }

  return (
    <PosAppShell>
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-[var(--pos-ink)]">{m.pos.orders.title}</h1>
          <input
            placeholder={m.pos.orders.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-64 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface)] px-3 text-xs text-[var(--pos-ink)]"
          />
        </div>

        {error ? (
          <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
        ) : null}
        {notice ? (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {notice}
          </p>
        ) : null}

        {visibleOrders.length === 0 ? (
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-8 text-center text-sm text-[var(--pos-muted)]">
            Belum ada struk transaksi pada shift ini.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((o) => (
              <div key={o.client_generated_uuid} className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--pos-ink)]">{o.receipt_number}</span>
                      <span className="rounded bg-[var(--pos-surface-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--pos-muted)]">
                        {o.payment_method}
                      </span>
                      <span className="rounded bg-[var(--pos-surface-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--pos-muted)]">
                        {o.sync_status === "PENDING_SYNC" ? "ANTREAN LOKAL" : "TERSIMPAN SERVER"}
                      </span>
                      {o.is_voided ? (
                        <span className="rounded bg-red-500/20 px-2 py-0.5 font-mono text-[10px] text-red-300">VOID</span>
                      ) : null}
                    </div>
                    <p className="mt-1 font-mono text-xs text-[var(--pos-muted)] tabular-nums">
                      Total {formatIdr(o.total_amount)} ·{" "}
                      {o.transaction_timestamp ? new Date(o.transaction_timestamp).toLocaleString("id-ID") : "—"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void pos.reprintOrder(o)}
                      className="flex h-10 items-center gap-1.5 rounded-xl border border-[var(--pos-border-strong)] px-3 text-xs font-medium text-[var(--pos-ink)]"
                    >
                      <Printer className="size-3.5" aria-hidden />
                      <span>{m.pos.orders.reprint}</span>
                    </button>
                    {!o.is_voided ? (
                      <button
                        type="button"
                        onClick={() => setVoidTarget(o)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-red-500/40 px-3 text-xs font-medium text-red-300"
                      >
                        <ShieldOff className="size-3.5" aria-hidden />
                        <span>{m.pos.orders.voidSameShift}</span>
                      </button>
                    ) : null}
                    {!o.is_voided && o.sync_status === "SYNCED_COMMITTED" ? (
                      <button
                        type="button"
                        disabled={!pos.isOnline}
                        onClick={() => {
                          setRefundTarget(o);
                          setRefundMethod(o.payment_method === "QRIS" ? "XENDIT_REFUND" : "CASH");
                        }}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-[var(--pos-border-strong)] px-3 text-xs font-medium text-[var(--pos-ink)] disabled:opacity-40"
                      >
                        <RotateCcw className="size-3.5" aria-hidden />
                        <span>{m.pos.orders.refundCrossShift}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {voidTarget ? (
          <div className="rounded-2xl border border-red-500/40 bg-[var(--pos-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-red-200">
              Void Struk {voidTarget.receipt_number} ({m.pos.orders.voidPinPrompt})
            </h2>
            <div className="grid gap-2 md:grid-cols-3">
              <input
                type="password"
                maxLength={6}
                placeholder="PIN Manajer 6 digit"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-xs"
              />
              <input
                placeholder="Alasan pembatalan wajib"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-xs"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setVoidTarget(null)} className="h-10 flex-1 rounded-xl border border-[var(--pos-border)] text-xs">
                  Batal
                </button>
                <button
                  type="button"
                  disabled={managerPin.length !== 6 || voidReason.trim().length < 3}
                  onClick={() => void handleVoid()}
                  className="h-10 flex-1 rounded-xl bg-red-600 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Konfirmasi Void
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {refundTarget ? (
          <div className="space-y-3 rounded-2xl border border-[var(--pos-accent)] bg-[var(--pos-surface)] p-4">
            <h2 className="text-sm font-semibold text-[var(--pos-ink)]">
              Ajukan Retur Lintas Shift · {refundTarget.receipt_number}
            </h2>
            {refundTarget.lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-2 text-xs">
                <span>
                  {l.product_name ?? l.sku} ({l.qty} {l.uom_name})
                </span>
                <select
                  value={condByLine[l.id] ?? "AVAILABLE_STOCK"}
                  onChange={(e) => setCondByLine((p) => ({ ...p, [l.id]: e.target.value as PosReturnCondition }))}
                  className="h-9 rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-2 text-xs"
                >
                  <option value="AVAILABLE_STOCK">Layak Jual (AVAILABLE_STOCK)</option>
                  <option value="DAMAGED_QUARANTINE">Rusak / Karantina</option>
                </select>
              </div>
            ))}
            <div className="grid gap-2 md:grid-cols-3">
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER")}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-xs"
              >
                <option value="CASH">Tunai (Laci Kas)</option>
                <option value="XENDIT_REFUND">Xendit Refund</option>
                <option value="BANK_TRANSFER">Transfer Bank</option>
              </select>
              <input
                placeholder="Alasan retur (min 5 karakter)"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-xs"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setRefundTarget(null)} className="h-10 flex-1 rounded-xl border border-[var(--pos-border)] text-xs">
                  Batal
                </button>
                <button
                  type="button"
                  disabled={refundReason.trim().length < 5}
                  onClick={() => void handleRefund()}
                  className="h-10 flex-1 rounded-xl bg-[var(--pos-accent)] text-xs font-semibold text-[var(--pos-accent-ink)] disabled:opacity-40"
                >
                  Ajukan Retur
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </PosAppShell>
  );
}
