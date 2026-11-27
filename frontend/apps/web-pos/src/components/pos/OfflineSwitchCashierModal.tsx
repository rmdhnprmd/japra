"use client";

import type { StoredPinVerifierRecord } from "@/lib/pos/indexedDb";
import { UserCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PosAlert, PosButton, PosInput, PosModal, PosModalHeader, PosSelect } from "./ui";

interface OfflineSwitchCashierModalProps {
  open: boolean;
  currentActorId: string;
  candidates: readonly StoredPinVerifierRecord[];
  onClose: () => void;
  onConfirmSwitch: (targetUserId: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenOnlineLogin: () => void;
}

export function OfflineSwitchCashierModal({
  open,
  currentActorId,
  candidates,
  onClose,
  onConfirmSwitch,
  onOpenOnlineLogin,
}: OfflineSwitchCashierModalProps) {
  const defaultTarget =
    candidates.find((c) => c.user_id !== currentActorId)?.user_id ?? candidates[0]?.user_id ?? "";
  const [selectedUserId, setSelectedUserId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveTargetId =
    selectedUserId && candidates.some((c) => c.user_id === selectedUserId)
      ? selectedUserId
      : defaultTarget;

  function resetFormState() {
    setSelectedUserId("");
    setPin("");
    setError(null);
    setBusy(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!effectiveTargetId) return;
    setBusy(true);
    setError(null);
    const res = await onConfirmSwitch(effectiveTargetId, pin);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "PIN POS kasir tidak sesuai.");
      setPin("");
    }
  }

  return (
    <PosModal
      open={open}
      onClose={onClose}
      onExited={resetFormState}
      ariaLabel="Ganti Kasir (Mode Offline)"
      maxWidthClassName="max-w-sm"
      zIndexClassName="z-[60]"
    >
      <PosModalHeader
        icon={<UserCheck className="size-5" aria-hidden />}
        tone="accent"
        iconBoxSize="lg"
        divided={false}
        onClose={onClose}
        closeAriaLabel="Tutup dialog ganti kasir offline"
        title="Ganti Kasir (Mode Offline)"
        subtitle="Verifikasi PIN POS staf cabang yang tersimpan di perangkat."
      />

      {candidates.length === 0 ? (
        <div className="mt-4 space-y-3">
          <PosAlert tone="warning">
            Belum ada verifier PIN staf cabang yang tersimpan di perangkat ini. Sambungkan internet
            untuk login online.
          </PosAlert>
          <div className="flex flex-col gap-2 sm:flex-row">
            <PosButton variant="secondary" size="md" onClick={onClose} className="flex-1">
              Batal
            </PosButton>
            <PosButton variant="primary" size="md" onClick={onOpenOnlineLogin} className="flex-1">
              Coba Login Online
            </PosButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error ? <PosAlert tone="danger">{error}</PosAlert> : null}

          <PosSelect
            label="Pilih Staf / Kasir Cabang"
            value={effectiveTargetId}
            onChange={(e) => {
              setSelectedUserId(e.target.value);
              setError(null);
            }}
          >
            {candidates.map((c) => (
              <option key={c.user_id} value={c.user_id}>
                {c.full_name}
                {c.staff_id ? ` (${c.staff_id})` : ""}
                {c.user_id === currentActorId ? " · Aktif" : ""}
              </option>
            ))}
          </PosSelect>

          <PosInput
            label="PIN POS Kasir Baru (6 digit)"
            type="password"
            numericOnly
            maxLength={6}
            required
            autoFocus
            mono
            autoComplete="one-time-code"
            placeholder="••••••"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="min-h-12 text-center text-lg tracking-[0.38em]"
          />

          <div className="flex gap-2 pt-1">
            <PosButton type="button" variant="secondary" size="md" onClick={onClose} className="flex-1">
              Batal
            </PosButton>
            <PosButton
              type="submit"
              variant="primary"
              size="md"
              loading={busy}
              disabled={!effectiveTargetId || !/^\d{6}$/.test(pin)}
              className="flex-1"
            >
              Aktifkan Kasir
            </PosButton>
          </div>

          <button
            type="button"
            onClick={onOpenOnlineLogin}
            className="w-full pt-1 text-center text-xs font-medium text-muted underline-offset-2 transition hover:text-ink hover:underline"
          >
            Butuh login akun baru? Buka halaman login
          </button>
        </form>
      )}
    </PosModal>
  );
}
