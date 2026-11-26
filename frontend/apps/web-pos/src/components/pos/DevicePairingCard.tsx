"use client";

import { ensureDeviceEcdsaKeypair } from "@/lib/pos/crypto";
import { pairHardwareDevice, provisionSandboxDevice } from "@/lib/pos/posApiClient";
import { Laptop, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

interface DevicePairingCardProps {
  isTrial: boolean;
  isTa: boolean;
  onPaired: (deviceId: string, deviceToken: string | null, eoek?: string) => Promise<void>;
}

export function DevicePairingCard({ isTrial, isTa, onPaired }: DevicePairingCardProps) {
  const [deviceName, setDeviceName] = useState("Terminal Kasir Utama");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePair(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { publicKeySpkiBase64 } = await ensureDeviceEcdsaKeypair();
    const fingerprint = `webpos-${typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 24) : "device"}-${Date.now().toString(36)}`;

    const res = await pairHardwareDevice({
      device_name: deviceName.trim(),
      device_fingerprint: fingerprint,
      device_public_key: publicKeySpkiBase64,
      ...(isTa ? { online_pin: pin.trim() } : { manager_pin: pin.trim() }),
    });
    setBusy(false);

    if (!res.ok) {
      setError(res.data.message ?? res.data.error ?? "Pairing perangkat ditolak.");
      return;
    }

    await onPaired(res.data.data.device.id, res.data.data.device_token, res.data.data.eoek);
  }

  async function handleSandbox() {
    setBusy(true);
    setError(null);
    const res = await provisionSandboxDevice();
    setBusy(false);
    if (!res.ok) {
      setError(res.data.message ?? "Gagal menyiapkan SANDBOX-POS-01.");
      return;
    }
    await onPaired(res.data.data.device.id, null);
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--pos-surface-2)] text-[var(--pos-accent)]">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[var(--pos-ink)]">Pairing Terminal POS (ECDSA P-256)</h2>
          <p className="text-xs text-[var(--pos-muted)]">
            Ikat perangkat ini ke cabang dengan kunci kriptografi perangkat &amp; Lease 72 jam.
          </p>
        </div>
      </div>

      {error ? (
        <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      ) : null}

      <form onSubmit={handlePair} className="mt-4 space-y-3 text-xs">
        <div>
          <label className="mb-1 block text-[var(--pos-muted)]">Nama Terminal</label>
          <input
            required
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 text-sm text-[var(--pos-ink)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[var(--pos-muted)]">
            {isTa ? "Online PIN Tenant Admin (6-8 digit)" : "PIN POS Manajer Cabang (6 digit)"}
          </label>
          <input
            required
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-sm text-[var(--pos-ink)]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="h-11 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
        >
          Pairing Perangkat Sekarang
        </button>
      </form>

      {isTrial ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSandbox()}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--pos-border-strong)] text-xs font-medium text-[var(--pos-ink)] hover:border-[var(--pos-accent)] disabled:opacity-50"
        >
          <Laptop className="size-4" aria-hidden />
          <span>Gunakan SANDBOX-POS-01 (Mode Trial)</span>
        </button>
      ) : null}
    </div>
  );
}
