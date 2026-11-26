"use client";

import { usePosMessages } from "./usePosLocale";
import { AlertTriangle } from "lucide-react";
import { useState, type FormEvent } from "react";

interface ClockCalibrationModalProps {
  onCalibrate: (params: {
    managerPin: string;
    eoek: string;
    targetStoreIsoTime: string;
  }) => Promise<{ ok: boolean; message?: string }>;
}

export function ClockCalibrationModal({ onCalibrate }: ClockCalibrationModalProps) {
  const m = usePosMessages();
  const [managerPin, setManagerPin] = useState("");
  const [eoek, setEoek] = useState("");
  const [storeDateTime, setStoreDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await onCalibrate({
      managerPin: managerPin.trim(),
      eoek: eoek.trim().toUpperCase(),
      targetStoreIsoTime: new Date(storeDateTime).toISOString(),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Kalibrasi waktu gagal.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
      <div className="w-full max-w-md rounded-2xl border border-red-500/50 bg-[var(--pos-surface)] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-6 shrink-0 text-red-400" aria-hidden />
          <div>
            <h2 className="text-base font-semibold text-red-200">{m.pos.clockModal.title}</h2>
            <p className="mt-1 text-xs text-[var(--pos-muted)]">{m.pos.clockModal.body}</p>
          </div>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-[var(--pos-muted)]">{m.pos.clockModal.managerPinLabel}</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={managerPin}
              onChange={(e) => setManagerPin(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm text-[var(--pos-ink)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[var(--pos-muted)]">{m.pos.clockModal.eoekLabel}</label>
            <input
              type="text"
              maxLength={16}
              required
              value={eoek}
              onChange={(e) => setEoek(e.target.value.toUpperCase())}
              className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm uppercase text-[var(--pos-ink)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[var(--pos-muted)]">{m.pos.clockModal.manualTimeLabel}</label>
            <input
              type="datetime-local"
              required
              value={storeDateTime}
              onChange={(e) => setStoreDateTime(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm text-[var(--pos-ink)]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {m.pos.clockModal.calibrateBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
