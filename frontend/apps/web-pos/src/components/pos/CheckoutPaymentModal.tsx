"use client";

import type { PosPaymentMethod, PosQrisIntentDto } from "@japra/api-contract";
import { checkQrisCheckoutStatus, createQrisCheckoutIntent } from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { buildQrSvgDataUrl } from "@/lib/pos/qrSvg";
import { printThermalReceipt } from "@/lib/pos/escposPrint";
import { usePosMessages } from "./usePosLocale";
import { calculateCashChange, formatIdr, generateUuidV7 } from "@japra/shared";
import { AlertTriangle, CheckCircle2, Printer, QrCode, RefreshCw, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

interface CheckoutPaymentModalProps {
  onClose: () => void;
}

export function CheckoutPaymentModal({ onClose }: CheckoutPaymentModalProps) {
  const pos = usePosSession();
  const m = usePosMessages();
  const total = pos.cartTotals.grandTotal;

  const [method, setMethod] = useState<PosPaymentMethod>("CASH");
  const [cashTenderedStr, setCashTenderedStr] = useState(String(total));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrisIntent, setQrisIntent] = useState<PosQrisIntentDto | null>(null);
  const [qrisSecondsLeft, setQrisSecondsLeft] = useState(180);
  const [qrisUnverified, setQrisUnverified] = useState(false);
  const [completedReceiptNo, setCompletedReceiptNo] = useState<string | null>(null);

  const cashTendered = Number(cashTenderedStr || 0);
  const { change, isSufficient } = calculateCashChange(total, cashTendered);

  useEffect(() => {
    if (!qrisIntent || qrisIntent.status !== "PENDING" || qrisUnverified) return;
    const poll = window.setInterval(async () => {
      const res = await checkQrisCheckoutStatus(pos.credentials, qrisIntent.intent_id);
      if (!res.ok) {
        if (res.networkError) setQrisUnverified(true);
        return;
      }
      setQrisIntent(res.data.data);
      if (res.data.data.status === "SETTLED") {
        pos.clearCart();
        setCompletedReceiptNo(res.data.data.receipt_number ?? "QRIS-SETTLED");
        await pos.refreshBootstrap();
      }
    }, 3_000);

    const tick = window.setInterval(() => {
      setQrisSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1_000);

    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [pos, qrisIntent, qrisUnverified]);

  async function handleCashSubmit(payMethod: PosPaymentMethod, abortedIntentId?: string | null) {
    setBusy(true);
    setError(null);
    const res = await pos.completeLocalSale(
      payMethod,
      payMethod === "CASH" ? cashTendered : total,
      abortedIntentId,
    );
    setBusy(false);

    if (!res.ok || !res.order) {
      setError(res.message ?? "Gagal menyelesaikan transaksi.");
      return;
    }
    setCompletedReceiptNo(res.order.receipt_number);
    if (pos.bootstrap) {
      void printThermalReceipt({
        storeName: pos.bootstrap.tenant.display_name,
        branchName: pos.bootstrap.branch.name,
        order: res.order,
        cashTendered: payMethod === "CASH" ? cashTendered : undefined,
        changeAmount: payMethod === "CASH" ? change : undefined,
      });
    }
  }

  async function handleStartQris() {
    if (!pos.activeShift) return;
    setBusy(true);
    setError(null);
    setQrisUnverified(false);

    const res = await createQrisCheckoutIntent(pos.credentials, {
      pos_shift_id: pos.activeShift.id,
      client_generated_uuid: generateUuidV7(),
      customer_id: pos.selectedCustomer?.id ?? null,
      discount_amount: pos.cartDiscountAmount,
      lines: pos.cartLines.map((l) => ({
        product_id: l.product_id,
        uom_name: l.uom_name,
        qty: l.qty,
        unit_price_snapshot: l.unit_price,
        tax_rate_snapshot: l.tax_rate > 1 ? l.tax_rate / 100 : l.tax_rate,
        discount_amount: l.discount_amount,
      })),
    });
    setBusy(false);

    if (!res.ok) {
      if (res.networkError) {
        setQrisUnverified(true);
      } else {
        setError(res.data.user_message ?? res.data.message ?? "Gagal membuat QRIS dinamis.");
      }
      return;
    }

    setQrisIntent(res.data.data);
    setQrisSecondsLeft(180);
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface)] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--pos-border)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--pos-ink)]">{m.pos.register.paymentTitle}</h2>
            <p className="font-mono text-lg font-bold text-[var(--pos-accent)] tabular-nums">{formatIdr(total)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-xl text-[var(--pos-muted)] hover:bg-[var(--pos-surface-2)]"
            aria-label="Tutup"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {completedReceiptNo ? (
          <div className="mt-5 space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-400" aria-hidden />
            <div>
              <p className="text-base font-semibold text-[var(--pos-ink)]">Pembayaran Berhasil</p>
              <p className="font-mono text-xs text-[var(--pos-muted)]">Struk: {completedReceiptNo}</p>
            </div>
            <div className="flex gap-2">
              {pos.lastPrintedReceipt ? (
                <button
                  type="button"
                  onClick={() =>
                    void pos.reprintOrder(
                      pos.lastPrintedReceipt!.order,
                      pos.lastPrintedReceipt!.cashTendered,
                      pos.lastPrintedReceipt!.changeAmount,
                    )
                  }
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--pos-border-strong)] text-xs font-medium text-[var(--pos-ink)]"
                >
                  <Printer className="size-4" aria-hidden />
                  <span>Cetak Ulang Struk</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="h-11 flex-1 rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)]"
              >
                Transaksi Berikutnya
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["CASH", "QRIS", "DEBIT_CARD", "TRANSFER"] as const).map((pm) => {
                const disabledQris = pm === "QRIS" && !pos.isOnline;
                return (
                  <button
                    key={pm}
                    type="button"
                    disabled={disabledQris || qrisIntent !== null}
                    onClick={() => setMethod(pm)}
                    className={`h-11 rounded-xl border text-xs font-semibold transition ${
                      method === pm
                        ? "border-[var(--pos-accent)] bg-[var(--pos-accent)] text-[var(--pos-accent-ink)]"
                        : "border-[var(--pos-border-strong)] bg-[var(--pos-bg)] text-[var(--pos-ink)] disabled:opacity-40"
                    }`}
                  >
                    {pm === "CASH"
                      ? m.pos.register.cashMethod
                      : pm === "QRIS"
                        ? m.pos.register.qrisMethod
                        : pm === "DEBIT_CARD"
                          ? m.pos.register.debitMethod
                          : m.pos.register.transferMethod}
                  </button>
                );
              })}
            </div>

            {error ? (
              <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            ) : null}

            {method === "CASH" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[total, 50_000, 100_000, 200_000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashTenderedStr(String(amt))}
                      className="h-9 rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-3 font-mono text-xs text-[var(--pos-ink)] hover:border-[var(--pos-accent)]"
                    >
                      {amt === total ? m.pos.register.exactCash : formatIdr(amt)}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  value={cashTenderedStr}
                  onChange={(e) => setCashTenderedStr(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-4 font-mono text-lg font-semibold text-[var(--pos-ink)] tabular-nums"
                />
                <div className="flex items-center justify-between rounded-xl border border-[var(--pos-border)] bg-[var(--pos-bg)] px-4 py-2.5 text-sm">
                  <span className="text-[var(--pos-muted)]">{m.pos.register.changeLabel}</span>
                  <span className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                    {formatIdr(change)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy || !isSufficient}
                  onClick={() => void handleCashSubmit("CASH")}
                  className="h-12 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-50"
                >
                  {m.pos.register.confirmCashPayment}
                </button>
              </div>
            ) : method === "QRIS" ? (
              <div className="space-y-3 text-center">
                {!qrisIntent && !qrisUnverified ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartQris()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)]"
                  >
                    <QrCode className="size-4" aria-hidden />
                    <span>{m.pos.register.generateQris}</span>
                  </button>
                ) : qrisUnverified ? (
                  <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-left">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden />
                      <div>
                        <p className="text-xs font-semibold text-amber-200">{m.pos.register.qrisUnverifiedTitle}</p>
                        <p className="mt-1 text-xs text-amber-100/80">{m.pos.register.qrisUnverifiedBody}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {qrisIntent ? (
                        <button
                          type="button"
                          onClick={async () => {
                            setQrisUnverified(false);
                            const chk = await checkQrisCheckoutStatus(pos.credentials, qrisIntent.intent_id);
                            if (chk.ok && chk.data.data.status === "SETTLED") {
                              pos.clearCart();
                              setCompletedReceiptNo(chk.data.data.receipt_number ?? "QRIS-SETTLED");
                            } else if (chk.networkError) {
                              setQrisUnverified(true);
                            }
                          }}
                          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--pos-surface-2)] text-xs font-medium text-[var(--pos-ink)]"
                        >
                          <RefreshCw className="size-3.5" aria-hidden />
                          <span>{m.pos.register.qrisRetryCheck}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void handleCashSubmit("CASH", qrisIntent?.intent_id ?? null)}
                        className="h-10 flex-1 rounded-xl bg-amber-500 text-xs font-semibold text-black"
                      >
                        {m.pos.register.qrisFallbackCash}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {qrisIntent?.qr_string ? (
                      <Image
                        src={buildQrSvgDataUrl(qrisIntent.qr_string)}
                        alt="QRIS Dinamis"
                        width={208}
                        height={208}
                        unoptimized
                        className="mx-auto size-52 rounded-xl border-4 border-white bg-white p-1"
                      />
                    ) : null}
                    <p className="font-mono text-xs text-[var(--pos-muted)]">
                      {m.pos.register.qrisWaiting} ({qrisSecondsLeft}s)
                    </p>
                    <button
                      type="button"
                      onClick={() => setQrisUnverified(true)}
                      className="h-9 rounded-lg border border-[var(--pos-border-strong)] px-3 text-xs text-[var(--pos-muted)] hover:text-[var(--pos-ink)]"
                    >
                      Koneksi Putus? Cek / Ganti Tunai
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCashSubmit(method)}
                className="h-12 w-full rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)]"
              >
                {m.pos.register.confirmCashPayment} ({method})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
