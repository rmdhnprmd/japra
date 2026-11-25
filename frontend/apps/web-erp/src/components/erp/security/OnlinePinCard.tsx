"use client";

import { AlertTriangle, KeyRound } from "lucide-react";
import { useState, useTransition } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { updateProfileOnlinePin } from "@/lib/workspace/workspaceClient";

interface OnlinePinCardProps {
  isPinCoolingActive: boolean;
  pinCoolingEndsAt: string | null | undefined;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function OnlinePinCard({
  isPinCoolingActive,
  pinCoolingEndsAt,
  onBeforeSubmit,
  onError,
  onSuccess,
}: OnlinePinCardProps) {
  const [isPending, startTransition] = useTransition();
  const [pinMode, setPinMode] = useState<"change" | "reset">("change");
  const [currentOnlinePin, setCurrentOnlinePin] = useState("");
  const [onlinePinPassword, setOnlinePinPassword] = useState("");
  const [newOnlinePin, setNewOnlinePin] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateProfileOnlinePin({
        mode: pinMode,
        current_pin: pinMode === "change" ? currentOnlinePin : undefined,
        current_password: pinMode === "reset" ? onlinePinPassword : undefined,
        new_online_pin: newOnlinePin,
      });
      if (!res.ok) {
        onError(res.data, "Gagal memperbarui PIN Online TA.");
        return;
      }
      setCurrentOnlinePin("");
      setOnlinePinPassword("");
      setNewOnlinePin("");
      await onSuccess(
        pinMode === "reset"
          ? "PIN Online TA direset. Masa tenang 24 jam (24-Hour High-Risk Cooling Period) telah aktif."
          : "PIN Online Tenant Admin berhasil diubah.",
      );
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <KeyRound className="size-4 text-warning" aria-hidden />
        <span>PIN Online Tenant Admin (6–8 Digit)</span>
      </h2>

      {isPinCoolingActive ? (
        <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-tint-peach p-3 text-xs text-[var(--tint-ink-peach)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            24-Hour High-Risk Cooling Period aktif hingga {formatDateTimeId(pinCoolingEndsAt)}.
          </span>
        </div>
      ) : null}

      <div className="flex gap-2 text-xs">
        <button
          type="button"
          onClick={() => setPinMode("change")}
          className={`rounded-lg px-3 py-1.5 font-medium ${
            pinMode === "change" ? "bg-accent-soft text-ink" : "bg-bg text-muted"
          }`}
        >
          Ubah (Tanpa Cooling)
        </button>
        <button
          type="button"
          onClick={() => setPinMode("reset")}
          className={`rounded-lg px-3 py-1.5 font-medium ${
            pinMode === "reset" ? "bg-tint-peach text-[var(--tint-ink-peach)]" : "bg-bg text-muted"
          }`}
        >
          Reset PIN (Aktifkan Cooling 24j)
        </button>
      </div>

      {pinMode === "change" ? (
        <div>
          <label className="mb-1 block text-[11px] text-muted">PIN Online Saat Ini</label>
          <input
            type="password"
            required
            inputMode="numeric"
            maxLength={8}
            value={currentOnlinePin}
            onChange={(e) => setCurrentOnlinePin(e.target.value.replace(/\D/g, ""))}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
      ) : (
        <div>
          <label className="mb-1 block text-[11px] text-muted">
            Kata Sandi Akun (memicu masa tenang 24 jam &amp; notifikasi Auditor Email)
          </label>
          <input
            type="password"
            required
            value={onlinePinPassword}
            onChange={(e) => setOnlinePinPassword(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
      )}

      <div>
        <label className="mb-1 block text-[11px] text-muted">PIN Online Baru (6–8 digit)</label>
        <input
          type="password"
          required
          inputMode="numeric"
          maxLength={8}
          value={newOnlinePin}
          onChange={(e) => setNewOnlinePin(e.target.value.replace(/\D/g, ""))}
          placeholder="Contoh: 739154"
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
        />
      </div>

      <button
        type="submit"
        disabled={isPending || newOnlinePin.length < 6}
        className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        {pinMode === "reset" ? "Reset PIN & Aktifkan Cooling 24j" : "Simpan PIN Online Baru"}
      </button>
    </form>
  );
}
