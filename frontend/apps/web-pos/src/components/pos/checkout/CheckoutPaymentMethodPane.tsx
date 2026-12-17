"use client";

import type {
  CrmVoucherRecord,
  PosCrmCustomerDto,
  PosPaymentChannelDto,
  PosPaymentMethod,
  PosQrisIntentDto,
} from "@japra/api-contract";
import { PosAlert } from "@/components/pos/ui";
import type { PosCredentials } from "@/lib/pos/posApiClient";
import { CashPaymentSection } from "./CashPaymentSection";
import { CrmCheckoutRedemptionBox } from "./CrmCheckoutRedemptionBox";
import { ManualPaymentSection, type ManualPaymentDetails } from "./ManualPaymentSection";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import { QrisPaymentSection } from "./QrisPaymentSection";
import { SplitTenderSection, type SplitTenderLeg } from "./SplitTenderSection";

interface CheckoutPaymentMethodPaneProps {
  method: PosPaymentMethod;
  onChangeMethod: (method: PosPaymentMethod) => void;
  totalAmount: number;
  orderAmountBeforeVoucher: number;
  grandTotalAfterVoucher: number;
  isOnline: boolean;
  busy: boolean;
  error: string | null;
  fallbackQrisId: string | null;
  cashTenderedStr: string;
  onChangeCashStr: (val: string) => void;
  changeAmount: number;
  isCashSufficient: boolean;
  channels: readonly PosPaymentChannelDto[];
  manualDetails: ManualPaymentDetails;
  onChangeManualDetails: (next: ManualPaymentDetails) => void;
  splitLegs: readonly SplitTenderLeg[];
  onChangeSplitLegs: (next: SplitTenderLeg[]) => void;
  crmEnabled: boolean;
  credentials: PosCredentials;
  selectedCustomer: PosCrmCustomerDto | null;
  offlineVouchers: readonly CrmVoucherRecord[];
  appliedVoucher: { code: string; discountAmount: number } | null;
  onApplyVoucher: (v: { code: string; discountAmount: number } | null) => void;
  redeemedPoints: number;
  onChangeRedeemedPoints: (pts: number) => void;
  qrisIntent: PosQrisIntentDto | null;
  qrisSecondsLeft: number;
  qrisUnverified: boolean;
  onStartQris: () => void;
  onStartSplitQris: (qrisLeg: SplitTenderLeg) => void;
  onMarkUnverified: () => void;
  onRetryQrisCheck: () => void;
  onFallbackCash: () => void;
  onConfirmNonQris: () => void;
  onConfirmSplit: () => void;
}

export function CheckoutPaymentMethodPane({
  method,
  onChangeMethod,
  totalAmount,
  orderAmountBeforeVoucher,
  grandTotalAfterVoucher,
  isOnline,
  busy,
  error,
  fallbackQrisId,
  cashTenderedStr,
  onChangeCashStr,
  changeAmount,
  isCashSufficient,
  channels,
  manualDetails,
  onChangeManualDetails,
  splitLegs,
  onChangeSplitLegs,
  crmEnabled,
  credentials,
  selectedCustomer,
  offlineVouchers,
  appliedVoucher,
  onApplyVoucher,
  redeemedPoints,
  onChangeRedeemedPoints,
  qrisIntent,
  qrisSecondsLeft,
  qrisUnverified,
  onStartQris,
  onStartSplitQris,
  onMarkUnverified,
  onRetryQrisCheck,
  onFallbackCash,
  onConfirmNonQris,
  onConfirmSplit,
}: CheckoutPaymentMethodPaneProps) {
  const lockedByQris = Boolean(qrisIntent && (method === "QRIS" || method === "SPLIT"));

  return (
    <div className="space-y-4">
      {error ? <PosAlert tone="danger">{error}</PosAlert> : null}

      {fallbackQrisId && method === "CASH" ? (
        <PosAlert tone="warning" title="Mode Fallback Tunai dari QRIS">
          Intent QRIS yang tertunda akan ditandai dibatalkan saat pembayaran tunai dikonfirmasi.
        </PosAlert>
      ) : null}

      <CrmCheckoutRedemptionBox
        crmEnabled={crmEnabled}
        isOnline={isOnline}
        credentials={credentials}
        orderAmountBeforeVoucher={orderAmountBeforeVoucher}
        grandTotalAfterVoucher={grandTotalAfterVoucher}
        selectedCustomer={selectedCustomer}
        offlineVouchers={offlineVouchers}
        appliedVoucher={appliedVoucher}
        onApplyVoucher={onApplyVoucher}
        redeemedPoints={redeemedPoints}
        onChangeRedeemedPoints={onChangeRedeemedPoints}
        locked={busy || lockedByQris}
      />

      <PaymentMethodSelector
        value={method}
        isOnline={isOnline}
        locked={lockedByQris}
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
        ) : method === "QRIS" || (method === "SPLIT" && qrisIntent) ? (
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
        ) : method === "SPLIT" ? (
          <SplitTenderSection
            total={totalAmount}
            isOnline={isOnline}
            busy={busy}
            channels={channels}
            legs={splitLegs}
            onChangeLegs={onChangeSplitLegs}
            onConfirmSplit={onConfirmSplit}
            onStartSplitQris={onStartSplitQris}
          />
        ) : (
          <ManualPaymentSection
            method={method}
            total={totalAmount}
            isOnline={isOnline}
            busy={busy}
            channels={channels}
            details={manualDetails}
            onChangeDetails={onChangeManualDetails}
            onConfirm={onConfirmNonQris}
          />
        )}
      </div>
    </div>
  );
}
