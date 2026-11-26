"use client";

import { PosAppShell } from "@/components/pos/PosAppShell";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { Download, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";

export default function PosSyncQueuePage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const [eoek, setEoek] = useState("");
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [exportOk, setExportOk] = useState<string | null>(null);

  async function handleExport(e: FormEvent) {
    e.preventDefault();
    setExportErr(null);
    setExportOk(null);
    const res = await pos.exportBackup(eoek.trim());
    if (!res.ok) {
      setExportErr(res.message ?? "Gagal membuat file cadangan terenkripsi.");
      return;
    }
    setExportOk("File .japra-pos-backup terenkripsi & ditandatangani ECDSA berhasil diunduh.");
    setEoek("");
  }

  return (
    <PosAppShell>
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-[var(--pos-ink)]">{m.pos.syncQueue.title}</h1>
          <button
            type="button"
            disabled={!pos.isOnline || pos.isSyncing}
            onClick={() => void pos.triggerSyncNow()}
            className="flex h-10 items-center gap-2 rounded-xl bg-[var(--pos-accent)] px-4 text-xs font-semibold text-[var(--pos-accent-ink)] disabled:opacity-40"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>{m.pos.syncQueue.syncNow}</span>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4">
            <p className="text-xs text-[var(--pos-muted)]">{m.pos.syncQueue.pendingReceipts}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--pos-ink)] tabular-nums">
              {pos.pendingOrders.length}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4">
            <p className="text-xs text-[var(--pos-muted)]">Kuota Durasi Offline</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--pos-ink)] tabular-nums">
              {Math.round(pos.guard.hoursSinceLastSync)}j / {pos.guard.maxHours}j
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4">
            <p className="text-xs text-[var(--pos-muted)]">Shift Offline Tertutup</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--pos-ink)] tabular-nums">
              {pos.guard.shiftsUsed} / {pos.guard.maxShifts}
            </p>
          </div>
        </div>

        {pos.pendingOrders.length > 0 ? (
          <div className="divide-y divide-[var(--pos-border)] rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)]">
            {pos.pendingOrders.map((o) => (
              <div key={o.client_generated_uuid} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-[var(--pos-ink)]">{o.receipt_number}</p>
                  <p className="font-mono text-[11px] text-[var(--pos-muted)]">
                    Attempt #{o.sync_attempts} {o.last_error ? `· ${o.last_error}` : ""}
                  </p>
                </div>
                <span className="font-mono font-semibold text-[var(--pos-accent)] tabular-nums">
                  {formatIdr(o.total_amount)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-6 text-center text-xs text-[var(--pos-muted)]">
            Semua struk lokal telah tersinkron dan dibersihkan secara aman setelah ACK server.
          </div>
        )}

        <form onSubmit={handleExport} className="space-y-3 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-5 text-xs">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pos-ink)]">{m.pos.syncQueue.exportBackupTitle}</h2>
            <p className="mt-1 text-[var(--pos-muted)]">{m.pos.syncQueue.exportBackupDesc}</p>
          </div>

          {exportErr ? (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-300">{exportErr}</p>
          ) : null}
          {exportOk ? (
            <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-emerald-300">
              {exportOk}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <input
              required
              maxLength={16}
              placeholder={m.pos.syncQueue.eoekInputPlaceholder}
              value={eoek}
              onChange={(e) => setEoek(e.target.value.toUpperCase())}
              className="h-11 min-w-60 flex-1 rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm uppercase text-[var(--pos-ink)]"
            />
            <button
              type="submit"
              className="flex h-11 items-center gap-2 rounded-xl bg-[var(--pos-surface-2)] px-4 font-semibold text-[var(--pos-ink)] hover:border-[var(--pos-accent)]"
            >
              <Download className="size-4" aria-hidden />
              <span>{m.pos.syncQueue.exportBtn}</span>
            </button>
          </div>
        </form>
      </div>
    </PosAppShell>
  );
}
