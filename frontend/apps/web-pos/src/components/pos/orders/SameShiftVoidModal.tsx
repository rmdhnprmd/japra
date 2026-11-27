"use client";

import { PosAlert, PosBadge, PosButton, PosInput, PosModal, PosModalHeader } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import type { OfflineVoidQuotaStatus } from "@/lib/pos/leaseGuard";
import { formatIdr } from "@japra/shared";
import { ShieldOff, WifiOff } from "lucide-react";
import { useState, type FormEvent } from "react";

interface SameShiftVoidModalProps {
  order: OfflineOrderRecord | null;
  isOnline: boolean;
  voidQuota: OfflineVoidQuotaStatus;
  hasManagerVerifier: boolean;
  onClose: () => void;
  onConfirmVoid: (
    order: OfflineOrderRecord,
    managerPin: string,
    reason: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onSuccess: (receiptNumber: string) => void;
}

export function SameShiftVoidModal({
  order,
  isOnline,
  voidQuota,
  hasManagerVerifier,
  onClose,
  onConfirmVoid,
  onSuccess,
}: SameShiftVoidModalProps) {
  const m = usePosMessages();
  const [managerPin, setManagerPin] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLocalOfflineVoid = !isOnline || order?.sync_status === "PENDING_SYNC";
  const missingOfflineVerifier = isLocalOfflineVoid && !hasManagerVerifier;

  function resetForm() {
    setManagerPin("");
    setReason("");
    setError(null);
    setBusy(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!order || missingOfflineVerifier) return;
    setBusy(true);
    setError(null);
    const res = await onConfirmVoid(order, managerPin.trim(), reason.trim());
    setBusy(false);

    if (!res.ok) {
      setError(res.message ?? "Void ditolak. Periksa PIN Manajer atau kuota offline.");
      return;
    }

    onSuccess(order.receipt_number);
    resetForm();
  }

  return (
    <PosModal
      open={Boolean(order)}
      onClose={onClose}
      onExited={resetForm}
      ariaLabel="Void struk shift aktif"
      maxWidthClassName="max-w-md"
    >
      {order ? (
        <div>
          <PosModalHeader
            icon={<ShieldOff className="size-4" aria-hidden />}
            tone="danger"
            title={`Void Struk ${order.receipt_number}`}
            subtitle={`Nilai Struk: ${formatIdr(order.total_amount)}`}
            subtitleMono
            onClose={onClose}
            closeAriaLabel="Tutup dialog void"
          />

          {isLocalOfflineVoid ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <PosBadge tone="warning" icon={<WifiOff className="size-3" aria-hidden />}>
                  Verifikasi Offline PBKDF2
                </PosBadge>
                <span className="font-mono text-xs text-muted tabular-nums">
                  Sisa kuota: {voidQuota.remainingItems}/{voidQuota.maxItems} struk ·{" "}
                  {formatIdr(voidQuota.remainingAmount)}
                </span>
              </div>
              {missingOfflineVerifier ? (
                <PosAlert tone="danger">
                  Verifier PIN Manajer belum tersimpan di perangkat ini. Sambungkan ke server
                  untuk mengunduh verifier sebelum melakukan void offline.
                </PosAlert>
              ) : null}
            </div>
          ) : null}

          <p className="mt-3 text-xs leading-relaxed text-muted">{m.pos.orders.voidPinPrompt}.</p>

          {error ? (
            <PosAlert tone="danger" className="mt-3">
              {error}
            </PosAlert>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <PosInput
              label="PIN POS Manajer Cabang (6 digit)"
              type="password"
              numericOnly
              maxLength={6}
              required
              mono
              autoComplete="one-time-code"
              placeholder="••••••"
              value={managerPin}
              onChange={(e) => setManagerPin(e.target.value)}
            />

            <PosInput
              label="Alasan Pembatalan"
              required
              placeholder="Contoh: Salah input jumlah item"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <div className="flex gap-2 pt-1">
              <PosButton variant="secondary" size="md" onClick={onClose} className="flex-1">
                {m.pos.common.cancel}
              </PosButton>
              <PosButton
                type="submit"
                variant="danger"
                size="md"
                loading={busy}
                disabled={missingOfflineVerifier || !/^\d{6}$/.test(managerPin) || reason.trim().length < 3}
                className="flex-1"
              >
                Konfirmasi Void
              </PosButton>
            </div>
          </form>
        </div>
      ) : null}
    </PosModal>
  );
}
