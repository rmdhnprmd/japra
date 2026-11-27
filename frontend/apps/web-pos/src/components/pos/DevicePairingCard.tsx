"use client";

import { ensureDeviceEcdsaKeypair } from "@/lib/pos/crypto";
import { extractPosApiError, pairHardwareDevice, provisionSandboxDevice } from "@/lib/pos/posApiClient";
import { Check, Copy, Laptop, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PosAlert, PosButton, PosCard, PosInput } from "./ui";

interface DevicePairingCardProps {
  isTrial: boolean;
  isTa: boolean;
  onPaired: (deviceId: string, deviceToken: string | null, eoek?: string) => Promise<void>;
  onCancel?: () => void;
}

export function DevicePairingCard({ isTrial, isTa, onPaired, onCancel }: DevicePairingCardProps) {
  const [deviceName, setDeviceName] = useState("Terminal Kasir Utama");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pairedEoek, setPairedEoek] = useState<{
    deviceId: string;
    deviceToken: string | null;
    eoek: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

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
      setError(extractPosApiError(res.data, "Pengikatan perangkat ditolak server."));
      return;
    }

    if (res.data.data.eoek) {
      setPairedEoek({
        deviceId: res.data.data.device.id,
        deviceToken: res.data.data.device_token,
        eoek: res.data.data.eoek,
      });
      return;
    }

    await onPaired(res.data.data.device.id, res.data.data.device_token, res.data.data.eoek);
  }

  async function handleContinueAfterEoek() {
    if (!pairedEoek) return;
    setBusy(true);
    await onPaired(pairedEoek.deviceId, pairedEoek.deviceToken, pairedEoek.eoek);
    setBusy(false);
  }

  async function handleCopyEoek() {
    if (!pairedEoek || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(pairedEoek.eoek).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  if (pairedEoek) {
    return (
      <PosCard padding="lg" className="mx-auto w-full max-w-md shadow-[var(--shadow-elevated)]">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
            <ShieldCheck className="size-5" aria-hidden />
          </div>
          <div>
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
              Perangkat Berhasil Diikat
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
              Catat Emergency Offline Override Key (EOEK)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              EOEK 16-karakter ini digunakan untuk kalibrasi jam & ekspor cadangan darurat saat offline. Kunci hanya ditampilkan satu kali.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-accent-border bg-accent-soft/60 p-4 text-center">
          <p className="font-mono text-xl font-bold tracking-[0.18em] text-ink select-all">
            {pairedEoek.eoek}
          </p>
          <PosButton
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            onClick={() => void handleCopyEoek()}
            className="mt-3"
          >
            {copied ? "EOEK Disalin" : "Salin EOEK 16-Karakter"}
          </PosButton>
        </div>

        <PosButton
          type="button"
          variant="primary"
          size="lg"
          loading={busy}
          onClick={() => void handleContinueAfterEoek()}
          className="mt-5 w-full"
        >
          Saya Sudah Mencatat EOEK · Lanjut ke Kasir
        </PosButton>
      </PosCard>
    );
  }

  async function handleSandbox() {
    setSandboxBusy(true);
    setError(null);
    const res = await provisionSandboxDevice();
    setSandboxBusy(false);
    if (!res.ok) {
      setError(extractPosApiError(res.data, "Gagal menyiapkan terminal SANDBOX-POS-01."));
      return;
    }
    await onPaired(res.data.data.device.id, null);
  }

  return (
    <PosCard padding="lg" className="mx-auto w-full max-w-md shadow-[var(--shadow-elevated)]">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            ECDSA P-256 · Lease 72 Jam
          </p>
          <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
            Ikat Perangkat Kasir
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Daftarkan perangkat ini ke cabang untuk mengaktifkan kunci kriptografi dan kuota offline.
          </p>
        </div>
      </div>

      {error ? (
        <PosAlert tone="danger" className="mt-4">
          {error}
        </PosAlert>
      ) : null}

      <form onSubmit={handlePair} className="mt-5 space-y-3.5">
        <PosInput
          label="Nama Terminal"
          required
          placeholder="Contoh: Kasir Depan 01"
          value={deviceName}
          onChange={(e) => setDeviceName(e.target.value)}
        />

        <PosInput
          label={isTa ? "Online PIN Tenant Admin (6–8 digit)" : "PIN POS Manajer Cabang (6 digit)"}
          required
          type="password"
          numericOnly
          maxLength={isTa ? 8 : 6}
          mono
          autoComplete="one-time-code"
          placeholder={isTa ? "Masukkan Online PIN Admin" : "Masukkan 6 digit PIN Manajer"}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />

        <PosButton
          type="submit"
          variant="primary"
          size="lg"
          loading={busy}
          disabled={sandboxBusy}
          className="w-full"
        >
          Ikat Perangkat Sekarang
        </PosButton>
      </form>

      {isTrial ? (
        <PosButton
          variant="secondary"
          size="md"
          loading={sandboxBusy}
          disabled={busy}
          leftIcon={<Laptop className="size-4" aria-hidden />}
          onClick={() => void handleSandbox()}
          className="mt-3 w-full"
        >
          Buka SANDBOX-POS-01 (Mode Uji Coba)
        </PosButton>
      ) : null}

      {onCancel ? (
        <PosButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy || sandboxBusy}
          onClick={onCancel}
          className="mt-2 w-full"
        >
          Ganti Akun
        </PosButton>
      ) : null}
    </PosCard>
  );
}
