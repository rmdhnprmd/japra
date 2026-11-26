"use client";

import { usePosMessages } from "./usePosLocale";
import { Lock, LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";

interface IdleLockOverlayProps {
  cashierName: string;
  hasLocalVerifier: boolean;
  onUnlock: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onSwitchCashier: () => Promise<void>;
}

export function IdleLockOverlay({
  cashierName,
  hasLocalVerifier,
  onUnlock,
  onSwitchCashier,
}: IdleLockOverlayProps) {
  const m = usePosMessages();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await onUnlock(pin);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "PIN POS tidak sesuai.");
      setPin("");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface)] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-[var(--pos-surface-2)] text-[var(--pos-accent)]">
            <Lock className="size-5" aria-hidden />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--pos-ink)]">{m.pos.lockModal.title}</h2>
            <p className="text-xs text-[var(--pos-muted)]">{cashierName}</p>
          </div>
        </div>

        <p className="mt-3 text-xs text-[var(--pos-muted)]">{m.pos.lockModal.subtitle}</p>
        {!hasLocalVerifier ? (
          <p className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
            Verifier PBKDF2 offline belum tersedia di perangkat ini; memerlukan koneksi online atau Ganti Kasir.
          </p>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            required
            autoFocus
            placeholder={m.pos.lockModal.pinPlaceholder}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="h-12 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-4 text-center font-mono text-lg tracking-[0.4em] text-[var(--pos-ink)]"
          />
          <button
            type="submit"
            disabled={busy || pin.trim().length !== 6}
            className="h-11 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
          >
            {m.pos.lockModal.unlockBtn}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void onSwitchCashier()}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--pos-border)] text-xs font-medium text-[var(--pos-muted)] hover:text-[var(--pos-ink)]"
        >
          <LogOut className="size-4" aria-hidden />
          <span>{m.pos.lockModal.switchUserBtn}</span>
        </button>
      </div>
    </div>
  );
}
