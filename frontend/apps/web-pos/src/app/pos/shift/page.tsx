"use client";

import { PosAppShell } from "@/components/pos/PosAppShell";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function PosShiftPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const router = useRouter();

  const [openingFloat, setOpeningFloat] = useState("200000");
  const [isCoverShift, setIsCoverShift] = useState(false);
  const [coverReason, setCoverReason] = useState("");

  const [moveType, setMoveType] = useState<"CASH_IN" | "CASH_OUT">("CASH_IN");
  const [moveAmount, setMoveAmount] = useState("");
  const [moveNotes, setMoveNotes] = useState("");

  const [actualCash, setActualCash] = useState("");
  const [varianceRes, setVarianceRes] = useState<"EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE">("EXPENSE_OR_OVERAGE");
  const [closeNotes, setCloseNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canCoverShift = Boolean(
    pos.bootstrap?.actor.roles.includes("BRANCH_MANAGER") || pos.bootstrap?.actor.is_tenant_admin,
  );

  async function handleOpen(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await pos.openShift(Number(openingFloat || 0), isCoverShift, coverReason.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Gagal membuka shift.");
      return;
    }
    router.push("/pos/register");
  }

  async function handleCashMovement(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await pos.recordCashMovement(moveType, Number(moveAmount || 0), moveNotes.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Gagal mencatat kas.");
      return;
    }
    setNotice(`${moveType === "CASH_IN" ? "Kas Masuk" : "Kas Keluar"} tersimpan.`);
    setMoveAmount("");
    setMoveNotes("");
  }

  async function handleClose(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await pos.closeShift(Number(actualCash || 0), varianceRes, closeNotes.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Gagal menutup shift.");
      return;
    }
    setNotice("Register ditutup & Z-Report disiapkan.");
    setActualCash("");
  }

  return (
    <PosAppShell>
      <div className="mx-auto max-w-3xl space-y-5">
        <h1 className="text-lg font-semibold text-[var(--pos-ink)]">{m.pos.shift.title}</h1>

        {error ? (
          <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
        ) : null}
        {notice ? (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {notice}
          </p>
        ) : null}

        {!pos.activeShift ? (
          <form onSubmit={handleOpen} className="space-y-4 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-5 text-xs">
            <div>
              <label className="mb-1 block text-[var(--pos-muted)]">{m.pos.shift.openingFloat} (Rp)</label>
              <input
                required
                type="number"
                min={0}
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-base text-[var(--pos-ink)] tabular-nums"
              />
            </div>

            {canCoverShift ? (
              <div className="space-y-2 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-bg)] p-3">
                <label className="flex items-center gap-2 font-medium text-[var(--pos-ink)]">
                  <input
                    type="checkbox"
                    checked={isCoverShift}
                    onChange={(e) => setIsCoverShift(e.target.checked)}
                    className="size-4 accent-emerald-500"
                  />
                  <span>{m.pos.shift.coverShiftToggle}</span>
                </label>
                {isCoverShift ? (
                  <input
                    required
                    placeholder={m.pos.shift.coverShiftReason}
                    value={coverReason}
                    onChange={(e) => setCoverReason(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-surface)] px-3 text-xs text-[var(--pos-ink)]"
                  />
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy || pos.guard.leaseExpired || pos.guard.hardExportOnlyLock}
              className="h-12 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
            >
              {m.pos.shift.openShiftBtn}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4">
              <div>
                <p className="font-mono text-sm font-semibold text-[var(--pos-ink)]">
                  {pos.activeShift.shift_number} · {pos.activeShift.cashier_name ?? "Kasir"}
                </p>
                <p className="font-mono text-xs text-[var(--pos-muted)] tabular-nums">
                  Modal Awal: {formatIdr(pos.activeShift.opening_cash_float)} · Transaksi Shift: {pos.shiftOrders.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-[var(--pos-border-strong)] px-3 text-xs font-medium text-[var(--pos-ink)]"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Cetak Ringkasan Z-Report</span>
              </button>
            </div>

            <form onSubmit={handleCashMovement} className="grid gap-3 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4 text-xs md:grid-cols-4">
              <select
                value={moveType}
                onChange={(e) => setMoveType(e.target.value as "CASH_IN" | "CASH_OUT")}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3"
              >
                <option value="CASH_IN">{m.pos.shift.cashIn}</option>
                <option value="CASH_OUT">{m.pos.shift.cashOut}</option>
              </select>
              <input
                required
                type="number"
                min={1}
                placeholder="Nominal (Rp)"
                value={moveAmount}
                onChange={(e) => setMoveAmount(e.target.value)}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono tabular-nums"
              />
              <input
                required
                placeholder="Keterangan (mis. Beli es batu)"
                value={moveNotes}
                onChange={(e) => setMoveNotes(e.target.value)}
                className="h-10 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3"
              />
              <button type="submit" disabled={busy} className="h-10 rounded-xl bg-[var(--pos-surface-2)] font-semibold text-[var(--pos-ink)]">
                Catat Kas Laci
              </button>
            </form>

            <form onSubmit={handleClose} className="space-y-3 rounded-2xl border border-amber-500/40 bg-[var(--pos-surface)] p-5 text-xs">
              <div>
                <h2 className="text-sm font-semibold text-[var(--pos-ink)]">{m.pos.shift.closeTitle}</h2>
                <p className="mt-0.5 text-[var(--pos-muted)]">{m.pos.shift.blindHint}</p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <input
                  required
                  type="number"
                  min={0}
                  placeholder={m.pos.shift.actualCashLabel}
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="h-11 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm tabular-nums"
                />
                <select
                  value={varianceRes}
                  onChange={(e) => setVarianceRes(e.target.value as "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE")}
                  className="h-11 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3"
                >
                  <option value="EXPENSE_OR_OVERAGE">{m.pos.shift.varianceExpense}</option>
                  <option value="STAFF_RECEIVABLE">{m.pos.shift.varianceStaffClaim}</option>
                </select>
                <input
                  placeholder="Catatan tutup register (opsional)"
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  className="h-11 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-xl bg-amber-500 text-sm font-semibold text-black disabled:opacity-50"
              >
                {m.pos.shift.closeShiftBtn}
              </button>
            </form>
          </div>
        )}
      </div>
    </PosAppShell>
  );
}
