"use client";

import type { PosOrderPaymentDto, PosPaymentMethod } from "@japra/api-contract";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { calculatePosCartTotals, formatIdr, roundRupiah } from "@japra/shared";
import { WifiOff, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CheckoutOrderSummaryPane } from "./checkout/CheckoutOrderSummaryPane";
import { CheckoutPaymentMethodPane } from "./checkout/CheckoutPaymentMethodPane";
import { CheckoutSuccessView } from "./checkout/CheckoutSuccessView";
import type { ManualPaymentDetails } from "./checkout/ManualPaymentSection";
import type { SplitTenderLeg } from "./checkout/SplitTenderSection";
import { useQrisCheckout } from "./checkout/useQrisCheckout";
import { PosBadge, PosModal } from "./ui";

interface CheckoutPaymentModalProps {
  onClose: () => void;
}

export function CheckoutPaymentModal({ onClose }: CheckoutPaymentModalProps) {
  const pos = usePosSession();
  const channels = pos.bootstrap?.payment_channels ?? [];

  const [method, setMethod] = useState<PosPaymentMethod>("CASH");
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [redeemedPoints, setRedeemedPoints] = useState(0);

  const effectiveTotals = useMemo(
    () =>
      calculatePosCartTotals(
        pos.cartLines.map((l) => ({
          qty: l.qty,
          unitPrice: l.unit_price,
          taxRate: l.tax_rate,
          discountAmount: l.discount_amount,
        })),
        {
          cartDiscountAmount:
            pos.cartDiscountAmount + (appliedVoucher?.discountAmount ?? 0),
          serviceChargeRate: pos.bootstrap?.branch.service_charge_rate ?? 0,
          isTaxInclusive: pos.bootstrap?.branch.is_tax_inclusive ?? false,
          branchTaxRate: pos.bootstrap?.branch.tax_rate ?? 0,
        },
      ),
    [
      appliedVoucher?.discountAmount,
      pos.bootstrap?.branch,
      pos.cartDiscountAmount,
      pos.cartLines,
    ],
  );

  const pointValueIdr = pos.selectedCustomer?.point_value_idr ?? 100;
  const loyaltyRedeemAmount = Math.min(
    effectiveTotals.grandTotal,
    Math.max(0, roundRupiah(redeemedPoints * pointValueIdr)),
  );
  const netPayableTotal = Math.max(
    0,
    roundRupiah(effectiveTotals.grandTotal - loyaltyRedeemAmount),
  );

  const [cashTenderedStr, setCashTenderedStr] = useState(() =>
    String(netPayableTotal || 0),
  );
  const [manualDetails, setManualDetails] = useState<ManualPaymentDetails>(() => {
    const edc = channels.find(
      (c) => c.payment_method === "DEBIT_CARD" || c.payment_method === "CREDIT_CARD",
    );
    return {
      pos_payment_channel_id: edc?.id ?? null,
      payment_method: (edc?.payment_method as ManualPaymentDetails["payment_method"]) ?? "DEBIT_CARD",
      card_type: edc?.card_type ?? "DEBIT",
      approval_code: "",
      rrn: "",
      last4: "",
    };
  });
  const [splitLegs, setSplitLegs] = useState<SplitTenderLeg[]>(() => {
    const cashCh = channels.find((c) => c.payment_method === "CASH");
    const nonCashCh = channels.find((c) => c.payment_method !== "CASH");
    const firstAmt = Math.min(50000, Math.floor(netPayableTotal / 2));
    const secondAmt = Math.max(0, netPayableTotal - firstAmt);
    return [
      {
        key: "leg-1",
        pos_payment_channel_id: cashCh?.id ?? null,
        payment_method: "CASH",
        card_type: "CASH",
        amountStr: String(firstAmt),
        approval_code: "",
        rrn: "",
        last4: "",
      },
      {
        key: "leg-2",
        pos_payment_channel_id: nonCashCh?.id ?? null,
        payment_method: nonCashCh?.payment_method ?? "DEBIT_CARD",
        card_type: nonCashCh?.card_type ?? "DEBIT",
        amountStr: String(secondAmt),
        approval_code: "",
        rrn: "",
        last4: "",
      },
    ];
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackQrisId, setFallbackQrisId] = useState<string | null>(null);
  const [settled, setSettled] = useState<{
    receiptNumber: string;
    totalAmount?: number;
    changeAmount?: number;
  } | null>(null);

  const cashTendered = Math.max(0, Number(cashTenderedStr) || 0);
  const changeAmount = cashTendered - netPayableTotal;
  const isCashSufficient = cashTendered >= netPayableTotal;

  const qris = useQrisCheckout({
    pos,
    setBusy,
    setError,
    onSettled: (receiptNumber, settledAmount) => {
      setSettled({ receiptNumber, totalAmount: settledAmount ?? netPayableTotal });
    },
  });

  const commonSaleOptions = {
    voucherCode: appliedVoucher?.code ?? null,
    voucherDiscountAmount: appliedVoucher?.discountAmount ?? 0,
    redeemedPoints,
    loyaltyRedeemAmount,
  };

  async function handleConfirmNonQris() {
    if (busy) return;
    setBusy(true);
    setError(null);

    const payments: PosOrderPaymentDto[] =
      method === "CASH"
        ? [
            {
              pos_payment_channel_id:
                channels.find((c) => c.payment_method === "CASH")?.id ?? null,
              payment_method: "CASH",
              card_type: "CASH",
              amount: netPayableTotal,
              tendered_amount: cashTendered,
              change_amount: Math.max(0, changeAmount),
            },
          ]
        : [
            {
              pos_payment_channel_id: manualDetails.pos_payment_channel_id,
              payment_method: manualDetails.payment_method,
              card_type: manualDetails.card_type,
              amount: netPayableTotal,
              approval_code: manualDetails.approval_code.trim() || null,
              rrn: manualDetails.rrn.trim() || null,
              last4: manualDetails.last4.trim() || null,
            },
          ];

    const res = await pos.completeLocalSale(
      method === "CASH" ? "CASH" : manualDetails.payment_method,
      method === "CASH" ? cashTendered : undefined,
      fallbackQrisId,
      { ...commonSaleOptions, payments },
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

  function buildSplitPaymentsPayload(): PosOrderPaymentDto[] {
    return splitLegs.map((l) => ({
      pos_payment_channel_id: l.pos_payment_channel_id,
      payment_method: l.payment_method,
      card_type: l.card_type,
      amount: Math.max(0, roundRupiah(Number(l.amountStr) || 0)),
      approval_code: l.approval_code.trim() || null,
      rrn: l.rrn.trim() || null,
      last4: l.last4.trim() || null,
    }));
  }

  async function handleConfirmSplit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const payments = buildSplitPaymentsPayload();
    const cashLegSum = payments
      .filter((p) => p.payment_method === "CASH")
      .reduce((s, p) => s + p.amount, 0);

    const res = await pos.completeLocalSale(
      "SPLIT",
      cashLegSum > 0 ? cashLegSum : undefined,
      fallbackQrisId,
      { ...commonSaleOptions, payments },
    );
    setBusy(false);
    if (!res.ok || !res.order) {
      setError(res.message ?? "Gagal menyelesaikan transaksi split-tender.");
      return;
    }
    setSettled({
      receiptNumber: res.order.receipt_number,
      totalAmount: res.order.total_amount,
    });
  }

  function handleStartSplitQris(qrisLeg: SplitTenderLeg) {
    const qrisAmt = Math.max(0, roundRupiah(Number(qrisLeg.amountStr) || 0));
    if (qrisAmt <= 0) return;
    void qris.startQris({
      qrisAmount: qrisAmt,
      qrisChannelId: qrisLeg.pos_payment_channel_id,
      payments: buildSplitPaymentsPayload(),
      voucherCode: appliedVoucher?.code ?? null,
      voucherDiscountAmount: appliedVoucher?.discountAmount ?? 0,
      redeemedPoints,
    });
  }

  const preVoucherAfterLineDisc = Math.max(
    0,
    roundRupiah(effectiveTotals.grossSubtotal - effectiveTotals.lineDiscountTotal),
  );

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
                  {formatIdr(netPayableTotal)}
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
              totals={effectiveTotals}
              discountAmount={pos.cartDiscountAmount}
              voucherCode={appliedVoucher?.code ?? null}
              voucherDiscountAmount={appliedVoucher?.discountAmount ?? 0}
              redeemedPoints={redeemedPoints}
              loyaltyRedeemAmount={loyaltyRedeemAmount}
              netPayableTotal={netPayableTotal}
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
                if (next === "TRANSFER" || next === "DEBIT_CARD" || next === "CREDIT_CARD") {
                  const ch = channels.find((c) => c.payment_method === next);
                  setManualDetails((prev) => ({
                    ...prev,
                    pos_payment_channel_id: ch?.id ?? null,
                    payment_method: next,
                    card_type: ch?.card_type ?? null,
                  }));
                }
              }}
              totalAmount={netPayableTotal}
              orderAmountBeforeVoucher={preVoucherAfterLineDisc}
              grandTotalAfterVoucher={effectiveTotals.grandTotal}
              isOnline={pos.isOnline}
              busy={busy}
              error={error}
              fallbackQrisId={fallbackQrisId}
              cashTenderedStr={cashTenderedStr}
              onChangeCashStr={setCashTenderedStr}
              changeAmount={changeAmount}
              isCashSufficient={isCashSufficient}
              channels={channels}
              manualDetails={manualDetails}
              onChangeManualDetails={setManualDetails}
              splitLegs={splitLegs}
              onChangeSplitLegs={setSplitLegs}
              crmEnabled={Boolean(pos.bootstrap?.branch.crm_enabled)}
              credentials={pos.credentials}
              selectedCustomer={pos.selectedCustomer}
              offlineVouchers={pos.bootstrap?.crm_vouchers ?? []}
              appliedVoucher={appliedVoucher}
              onApplyVoucher={(v) => {
                setAppliedVoucher(v);
                setCashTenderedStr((prev) => {
                  const nextTotal = Math.max(
                    0,
                    roundRupiah(
                      pos.cartTotals.grandTotal - (v?.discountAmount ?? 0) - loyaltyRedeemAmount,
                    ),
                  );
                  return Number(prev) === netPayableTotal ? String(nextTotal) : prev;
                });
              }}
              redeemedPoints={redeemedPoints}
              onChangeRedeemedPoints={(pts) => {
                setRedeemedPoints(pts);
                const nextRedeem = Math.min(effectiveTotals.grandTotal, pts * pointValueIdr);
                const nextNet = Math.max(0, roundRupiah(effectiveTotals.grandTotal - nextRedeem));
                setCashTenderedStr(String(nextNet));
              }}
              qrisIntent={qris.qrisIntent}
              qrisSecondsLeft={qris.qrisSecondsLeft}
              qrisUnverified={qris.qrisUnverified}
              onStartQris={() =>
                void qris.startQris({
                  voucherCode: appliedVoucher?.code ?? null,
                  voucherDiscountAmount: appliedVoucher?.discountAmount ?? 0,
                  redeemedPoints,
                })
              }
              onStartSplitQris={handleStartSplitQris}
              onMarkUnverified={qris.markUnverified}
              onRetryQrisCheck={() => void qris.retryCheck()}
              onFallbackCash={() => {
                if (qris.qrisIntent) setFallbackQrisId(qris.qrisIntent.intent_id);
                qris.abortPolling();
                setMethod("CASH");
              }}
              onConfirmNonQris={() => void handleConfirmNonQris()}
              onConfirmSplit={() => void handleConfirmSplit()}
            />
          </div>
        </div>
      )}
    </PosModal>
  );
}
