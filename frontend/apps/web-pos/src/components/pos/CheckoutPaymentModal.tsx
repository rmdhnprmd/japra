"use client";

import type { PosPaymentMethod } from "@japra/api-contract";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { WifiOff, X } from "lucide-react";
import { useState } from "react";
import { CheckoutOrderSummaryPane } from "./checkout/CheckoutOrderSummaryPane";
import { CheckoutPaymentMethodPane } from "./checkout/CheckoutPaymentMethodPane";
import { CheckoutSuccessView } from "./checkout/CheckoutSuccessView";
import { useQrisCheckout } from "./checkout/useQrisCheckout";
import { PosBadge, PosModal } from "./ui";

interface CheckoutPaymentModalProps {
  onClose: () => void;
}

export function CheckoutPaymentModal({ onClose }: CheckoutPaymentModalProps) {
  const pos = usePosSession();
  const [method, setMethod] = useState<PosPaymentMethod>("CASH");
  const [cashTenderedStr, setCashTenderedStr] = useState(() =>
    String(pos.cartTotals.grandTotal || 0),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackQrisId, setFallbackQrisId] = useState<string | null>(null);
  const [settled, setSettled] = useState<{
    receiptNumber: string;
    totalAmount?: number;
    changeAmount?: number;
  } | null>(null);

  const totalAmount = pos.cartTotals.grandTotal;
  const cashTendered = Math.max(0, Number(cashTenderedStr) || 0);
  const changeAmount = cashTendered - totalAmount;
  const isCashSufficient = cashTendered >= totalAmount;

  const qris = useQrisCheckout({
    pos,
    setBusy,
    setError,
    onSettled: (receiptNumber, settledAmount) => {
      setSettled({ receiptNumber, totalAmount: settledAmount ?? totalAmount });
    },
  });

  async function handleConfirmNonQris() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await pos.completeLocalSale(
      method,
      method === "CASH" ? cashTendered : undefined,
      fallbackQrisId,
    );
    setBusy(false);
    if (!res.ok || !res.order) {
      setError(res.message ?? "Gagal menyelesaikan transaksi.");
      return;
    }
    setSettled({
      receiptNumber: res.order.receipt_number,
      totalAmount: res.order.total_amount,
      changeAmount: method === "CASH" ? Math.max(0, changeAmount) : undefined,
    });
  }

  return (
    <PosModal
      open
      onClose={busy ? undefined : onClose}
      dismissible={!busy}
      ariaLabel="Pembayaran Transaksi POS"
      maxWidthClassName={settled ? "max-w-md" : "max-w-4xl"}
    >
      {settled ? (
        <CheckoutSuccessView
          receiptNumber={settled.receiptNumber}
          totalAmount={settled.totalAmount}
          changeAmount={settled.changeAmount}
          canReprint={Boolean(pos.lastPrintedReceipt)}
          onReprint={() => {
            if (!pos.lastPrintedReceipt) return;
            void pos.reprintOrder(
              pos.lastPrintedReceipt.order,
              pos.lastPrintedReceipt.cashTendered,
              pos.lastPrintedReceipt.changeAmount,
            );
          }}
          onNewTransaction={onClose}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold tracking-tight text-ink">
                  Pembayaran Kasir
                </h2>
                {!pos.isOnline ? (
                  <PosBadge tone="warning" mono={false} icon={<WifiOff className="size-3" aria-hidden />}>
                    Offline Mode
                  </PosBadge>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Total Tagihan:{" "}
                <strong className="font-mono text-ink tabular-nums">
                  {formatIdr(totalAmount)}
                </strong>
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Tutup modal pembayaran"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-muted transition hover:text-ink disabled:opacity-45"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-[0.95fr_1.15fr]">
            <CheckoutOrderSummaryPane
              lines={pos.cartLines}
              totals={pos.cartTotals}
              discountAmount={pos.cartDiscountAmount}
              orderType={pos.orderType}
              orderLabel={pos.orderLabel}
              customerName={pos.selectedCustomer?.name ?? null}
              cashierName={pos.bootstrap?.actor.full_name ?? "Kasir POS"}
              isTaxInclusive={pos.bootstrap?.branch.is_tax_inclusive ?? false}
            />

            <CheckoutPaymentMethodPane
              method={method}
              onChangeMethod={(next) => {
                setError(null);
                setMethod(next);
              }}
              totalAmount={totalAmount}
              isOnline={pos.isOnline}
              busy={busy}
              error={error}
              fallbackQrisId={fallbackQrisId}
              cashTenderedStr={cashTenderedStr}
              onChangeCashStr={setCashTenderedStr}
              changeAmount={changeAmount}
              isCashSufficient={isCashSufficient}
              qrisIntent={qris.qrisIntent}
              qrisSecondsLeft={qris.qrisSecondsLeft}
              qrisUnverified={qris.qrisUnverified}
              onStartQris={() => void qris.startQris()}
              onMarkUnverified={qris.markUnverified}
              onRetryQrisCheck={() => void qris.retryCheck()}
              onFallbackCash={() => {
                if (qris.qrisIntent) setFallbackQrisId(qris.qrisIntent.intent_id);
                qris.abortPolling();
                setMethod("CASH");
              }}
              onConfirmNonQris={() => void handleConfirmNonQris()}
            />
          </div>
        </div>
      )}
    </PosModal>
  );
}
