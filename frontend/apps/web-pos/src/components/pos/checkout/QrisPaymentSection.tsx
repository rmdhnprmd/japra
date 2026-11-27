"use client";

import type { PosQrisIntentDto } from "@japra/api-contract";
import { PosAlert, PosBadge, PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { buildQrSvgDataUrl } from "@/lib/pos/qrSvg";
import { Clock, QrCode, RefreshCw, ShieldCheck } from "lucide-react";
import Image from "next/image";

interface QrisPaymentSectionProps {
  isOnline: boolean;
  qrisIntent: PosQrisIntentDto | null;
  qrisSecondsLeft: number;
  qrisUnverified: boolean;
  busy: boolean;
  onStartQris: () => void;
  onMarkUnverified: () => void;
  onRetryCheck: () => void;
  onFallbackCash: () => void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function QrisPaymentSection({
  isOnline,
  qrisIntent,
  qrisSecondsLeft,
  qrisUnverified,
  busy,
  onStartQris,
  onMarkUnverified,
  onRetryCheck,
  onFallbackCash,
}: QrisPaymentSectionProps) {
  const m = usePosMessages();

  if (!qrisIntent && !qrisUnverified) {
    return (
      <div className="space-y-3.5">
        {!isOnline ? (
          <PosAlert tone="warning" title="QRIS Dinamis Memerlukan Koneksi Server">
            Perangkat sedang offline atau server tidak terjangkau. Pilih metode Tunai, Kartu Debit,
            atau Transfer Bank untuk menyimpan transaksi secara lokal.
          </PosAlert>
        ) : (
          <div className="rounded-xl border border-line bg-surface-2/60 p-4">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
                <QrCode className="size-5" aria-hidden />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-ink">QRIS Dinamis EMVCo</p>
                <p className="text-xs leading-relaxed text-muted">
                  Nominal tagihan dikunci otomatis pada kode QR. Transaksi langsung selesai begitu
                  dana terkonfirmasi dari aplikasi bank atau e-wallet pelanggan.
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <PosBadge tone="positive" mono={false} icon={<ShieldCheck className="size-3" aria-hidden />}>
                Rekonsiliasi otomatis
              </PosBadge>
              <PosBadge tone="neutral" icon={<Clock className="size-3" aria-hidden />}>
                Batas 03:00
              </PosBadge>
            </div>
          </div>
        )}

        <PosButton
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!isOnline}
          leftIcon={<QrCode className="size-4" aria-hidden />}
          onClick={onStartQris}
          className="w-full"
        >
          {m.pos.register.generateQris}
        </PosButton>
      </div>
    );
  }

  if (qrisUnverified) {
    return (
      <div className="space-y-3.5">
        <PosAlert
          tone="warning"
          title={
            qrisIntent
              ? m.pos.register.qrisUnverifiedTitle
              : "Koneksi ke Server Terputus Saat Membuat QRIS"
          }
        >
          {qrisIntent
            ? m.pos.register.qrisUnverifiedBody
            : "Kode QRIS belum dibuat karena server tidak dapat dihubungi. Anda dapat mencoba lagi, memilih Kartu Debit / Transfer Bank di atas, atau menyelesaikan pembayaran secara Tunai."}
        </PosAlert>
        <div className="flex flex-wrap gap-2">
          {qrisIntent ? (
            <PosButton
              variant="secondary"
              size="md"
              loading={busy}
              leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
              onClick={onRetryCheck}
              className="flex-1"
            >
              {m.pos.register.qrisRetryCheck}
            </PosButton>
          ) : (
            <PosButton
              variant="secondary"
              size="md"
              loading={busy}
              leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
              onClick={onStartQris}
              className="flex-1"
            >
              Coba Buat QRIS Lagi
            </PosButton>
          )}
          <PosButton
            variant="warning"
            size="md"
            loading={busy}
            onClick={onFallbackCash}
            className="flex-1"
          >
            {qrisIntent ? m.pos.register.qrisFallbackCash : "Bayar Tunai Sekarang"}
          </PosButton>
        </div>
      </div>
    );
  }

  const progressPct = Math.min(100, Math.max(0, (qrisSecondsLeft / 180) * 100));

  return (
    <div className="rounded-xl border border-line bg-surface-2/60 p-4 text-center">
      {qrisIntent?.qr_string ? (
        <div className="mx-auto inline-flex flex-col items-center rounded-2xl border border-line bg-white p-3.5">
          <Image
            src={buildQrSvgDataUrl(qrisIntent.qr_string)}
            alt="Kode QRIS Dinamis EMVCo"
            width={208}
            height={208}
            unoptimized
            className="size-48 sm:size-52"
          />
        </div>
      ) : null}

      <div className="mx-auto mt-3.5 max-w-xs space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="size-2 rounded-full bg-accent animate-pulse" aria-hidden />
            {m.pos.register.qrisWaiting}
          </span>
          <span className="font-mono font-semibold text-accent tabular-nums">
            {formatCountdown(qrisSecondsLeft)}
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="mt-3">
        <PosButton variant="ghost" size="sm" onClick={onMarkUnverified}>
          Koneksi Terputus? Cek atau Ganti Tunai
        </PosButton>
      </div>
    </div>
  );
}
