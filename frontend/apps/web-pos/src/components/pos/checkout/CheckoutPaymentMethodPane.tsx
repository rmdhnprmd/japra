"use client";

import type { PosPaymentMethod, PosQrisIntentDto } from "@japra/api-contract";
import { PosAlert } from "@/components/pos/ui";
import { CashPaymentSection } from "./CashPaymentSection";
import { ManualPaymentSection } from "./ManualPaymentSection";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import { QrisPaymentSection } from "./QrisPaymentSection";

interface CheckoutPaymentMethodPaneProps {
  method: PosPaymentMethod;
  onChangeMethod: (method: PosPaymentMethod) => void;
  totalAmount: number;
  isOnline: boolean;
  busy: boolean;
  error: string | null;
  fallbackQrisId: string | null;
  cashTenderedStr: string;
  onChangeCashStr: (val: string) => void;
  changeAmount: number;
  isCashSufficient: boolean;
  qrisIntent: PosQrisIntentDto | null;
  qrisSecondsLeft: number;
  qrisUnverified: boolean;
  onStartQris: () => void;
  onMarkUnverified: () => void;
  onRetryQrisCheck: () => void;
  onFallbackCash: () => void;
  onConfirmNonQris: () => void;
}

export function CheckoutPaymentMethodPane({
  method,
  onChangeMethod,
  totalAmount,
  isOnline,
  busy,
  error,
  fallbackQrisId,
  cashTenderedStr,
  onChangeCashStr,
  changeAmount,
  isCashSufficient,
  qrisIntent,
  qrisSecondsLeft,
  qrisUnverified,
  onStartQris,
  onMarkUnverified,
  onRetryQrisCheck,
  onFallbackCash,
  onConfirmNonQris,
}: CheckoutPaymentMethodPaneProps) {
  return (
    <div className="space-y-4">
      {error ? <PosAlert tone="danger">{error}</PosAlert> : null}

      {fallbackQrisId && method === "CASH" ? (
        <PosAlert tone="warning" title="Mode Fallback Tunai dari QRIS">
          Intent QRIS yang tertunda akan ditandai dibatalkan saat pembayaran tunai dikonfirmasi.
        </PosAlert>
      ) : null}

      <PaymentMethodSelector
        value={method}
        isOnline={isOnline}
        locked={Boolean(qrisIntent && method === "QRIS")}
        onChange={onChangeMethod}
      />

      <div className="rounded-[var(--r-card)] border border-line bg-surface p-4">
        {method === "CASH" ? (
          <CashPaymentSection
            total={totalAmount}
            cashTenderedStr={cashTenderedStr}
            onChangeCashStr={onChangeCashStr}
            change={changeAmount}
            isSufficient={isCashSufficient}
            busy={busy}
            onConfirm={onConfirmNonQris}
          />
        ) : method === "QRIS" ? (
          <QrisPaymentSection
            isOnline={isOnline}
            qrisIntent={qrisIntent}
            qrisSecondsLeft={qrisSecondsLeft}
            qrisUnverified={qrisUnverified}
            busy={busy}
            onStartQris={onStartQris}
            onMarkUnverified={onMarkUnverified}
            onRetryCheck={onRetryQrisCheck}
            onFallbackCash={onFallbackCash}
          />
        ) : (
          <ManualPaymentSection
            method={method}
            total={totalAmount}
            isOnline={isOnline}
            busy={busy}
            onConfirm={onConfirmNonQris}
          />
        )}
      </div>
    </div>
  );
}
