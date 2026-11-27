"use client";

import type { PosPaymentMethod } from "@japra/api-contract";
import { PosAlert, PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { formatIdr } from "@japra/shared";
import { ArrowRight, CheckCircle2, CreditCard, Landmark } from "lucide-react";

interface ManualPaymentSectionProps {
  method: Exclude<PosPaymentMethod, "CASH" | "QRIS">;
  total: number;
  isOnline: boolean;
  busy: boolean;
  onConfirm: () => void;
}

export function ManualPaymentSection({
  method,
  total,
  isOnline,
  busy,
  onConfirm,
}: ManualPaymentSectionProps) {
  const m = usePosMessages();
  const isDebit = method === "DEBIT_CARD";
  const Icon = isDebit ? CreditCard : Landmark;

  const title = isDebit ? "Verifikasi Mesin EDC (Kartu Debit)" : "Verifikasi Transfer Bank";
  const steps = isDebit
    ? [
        <>
          Proses transaksi senilai{" "}
          <span className="font-mono font-semibold text-ink tabular-nums">{formatIdr(total)}</span>{" "}
          pada terminal EDC cabang.
        </>,
        <>Pastikan struk fisik EDC keluar dengan status berhasil sebelum menyimpan transaksi.</>,
      ]
    : [
        <>
          Pastikan pelanggan mentransfer tepat{" "}
          <span className="font-mono font-semibold text-ink tabular-nums">{formatIdr(total)}</span>{" "}
          ke rekening resmi toko.
        </>,
        <>Periksa mutasi masuk atau bukti transfer pelanggan sebelum mencetak struk kasir.</>,
      ];

  return (
    <div className="space-y-3.5">
      {!isOnline ? (
        <PosAlert tone="warning" title="Pencatatan Offline Aktif">
          Pastikan pembayaran {isDebit ? "Kartu Debit (EDC)" : "Transfer Bank"} sudah terkonfirmasi.
          Struk akan disimpan di IndexedDB dan disinkronkan saat server kembali online.
        </PosAlert>
      ) : null}

      <div className="rounded-xl border border-line bg-surface-2/60 p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
            <Icon className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{title}</p>
            <p className="text-xs text-muted">
              {isDebit
                ? "Konfirmasi otorisasi kartu sebelum menyelesaikan nota"
                : "Konfirmasi dana diterima sebelum menyelesaikan nota"}
            </p>
          </div>
        </div>

        <ul className="mt-3.5 space-y-2 border-t border-line pt-3 text-xs leading-relaxed text-muted">
          {steps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
              <span>{step}</span>
            </li>
          ))}
        </ul>
      </div>

      <PosButton
        variant="primary"
        size="lg"
        loading={busy}
        rightIcon={<ArrowRight className="size-4" aria-hidden />}
        onClick={onConfirm}
        className="w-full"
      >
        {m.pos.register.confirmCashPayment} ({isDebit ? "Debit" : "Transfer"})
      </PosButton>
    </div>
  );
}
