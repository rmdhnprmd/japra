"use client";

import type { CrmVoucherRecord, PosCrmCustomerDto } from "@japra/api-contract";
import { PosBadge } from "@/components/pos/ui";
import { validatePosVoucherOnline, type PosCredentials } from "@/lib/pos/posApiClient";
import { formatIdr } from "@japra/shared";
import { Gift, Ticket, X } from "lucide-react";
import { useState } from "react";

interface CrmCheckoutRedemptionBoxProps {
  crmEnabled: boolean;
  isOnline: boolean;
  credentials: PosCredentials;
  orderAmountBeforeVoucher: number;
  grandTotalAfterVoucher: number;
  selectedCustomer: PosCrmCustomerDto | null;
  offlineVouchers: readonly CrmVoucherRecord[];
  appliedVoucher: { code: string; discountAmount: number } | null;
  onApplyVoucher: (v: { code: string; discountAmount: number } | null) => void;
  redeemedPoints: number;
  onChangeRedeemedPoints: (pts: number) => void;
  locked: boolean;
}

export function CrmCheckoutRedemptionBox({
  crmEnabled,
  isOnline,
  credentials,
  orderAmountBeforeVoucher,
  grandTotalAfterVoucher,
  selectedCustomer,
  offlineVouchers,
  appliedVoucher,
  onApplyVoucher,
  redeemedPoints,
  onChangeRedeemedPoints,
  locked,
}: CrmCheckoutRedemptionBoxProps) {
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);

  if (!crmEnabled) {
    return null;
  }

  const pointValueIdr = selectedCustomer?.point_value_idr ?? 100;
  const maxRedeemableByTotal =
    pointValueIdr > 0 ? Math.floor(grandTotalAfterVoucher / pointValueIdr) : 0;
  const maxRedeemablePoints = Math.max(
    0,
    Math.min(selectedCustomer?.loyalty_points ?? 0, maxRedeemableByTotal),
  );
  const pointsValueIdr = Math.min(grandTotalAfterVoucher, redeemedPoints * pointValueIdr);

  async function handleValidateVoucher() {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return;
    setVoucherError(null);
    setValidating(true);

    if (isOnline) {
      const res = await validatePosVoucherOnline(credentials, {
        code,
        order_amount: orderAmountBeforeVoucher,
        customer_id: selectedCustomer?.id ?? null,
      });
      setValidating(false);
      if (res.ok && res.data.validation) {
        onApplyVoucher({
          code: res.data.validation.code,
          discountAmount: res.data.validation.discount_amount,
        });
        setVoucherInput("");
        return;
      }
      if (!res.networkError) {
        setVoucherError(res.data.user_message ?? res.data.message ?? "Voucher tidak valid.");
        return;
      }
    } else {
      setValidating(false);
    }

    // Offline fallback validation against bootstrap.crm_vouchers snapshot
    const v = offlineVouchers.find((item) => item.code.toUpperCase() === code && item.is_active);
    if (!v) {
      setVoucherError("Voucher tidak ditemukan atau tidak aktif.");
      return;
    }
    if (orderAmountBeforeVoucher < v.min_order_amount) {
      setVoucherError(`Minimal belanja ${formatIdr(v.min_order_amount)}.`);
      return;
    }
    let disc =
      v.discount_type === "PERCENTAGE"
        ? Math.round(orderAmountBeforeVoucher * (v.discount_value / 100))
        : Math.round(v.discount_value);
    if (v.max_discount_amount !== null) disc = Math.min(disc, v.max_discount_amount);
    disc = Math.min(disc, orderAmountBeforeVoucher);
    onApplyVoucher({ code: v.code, discountAmount: disc });
    setVoucherInput("");
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
      {/* Voucher Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Ticket className="size-3.5 text-accent" aria-hidden />
            Voucher Promo CRM
          </span>
          {appliedVoucher ? (
            <PosBadge tone="positive">
              {appliedVoucher.code} (-{formatIdr(appliedVoucher.discountAmount)})
            </PosBadge>
          ) : null}
        </div>

        {appliedVoucher ? (
          <div className="flex items-center justify-between rounded-lg border border-positive/30 bg-positive/10 px-2.5 py-1.5">
            <span className="font-mono font-semibold text-positive">
              {appliedVoucher.code} diterapkan
            </span>
            <button
              type="button"
              disabled={locked}
              onClick={() => onApplyVoucher(null)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-danger disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden />
              Hapus
            </button>
          </div>
        ) : (
          <div className="flex gap-1.5">
            <input
              type="text"
              disabled={locked || validating}
              placeholder="Masukkan kode voucher..."
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
              className="h-8 flex-1 rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink uppercase placeholder:normal-case focus:border-accent focus:outline-none disabled:opacity-55"
            />
            <button
              type="button"
              disabled={locked || validating || !voucherInput.trim()}
              onClick={() => void handleValidateVoucher()}
              className="h-8 cursor-pointer rounded-lg border border-accent-border bg-accent-soft px-3 text-xs font-semibold text-accent-text transition hover:bg-accent hover:text-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {validating ? "..." : "Pakai"}
            </button>
          </div>
        )}
        {voucherError ? <p className="text-[11px] text-danger">{voucherError}</p> : null}
      </div>

      {/* Loyalty Points Redemption */}
      {selectedCustomer && selectedCustomer.loyalty_points > 0 ? (
        <div className="space-y-1.5 border-t border-line pt-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Gift className="size-3.5 text-accent" aria-hidden />
              Tukar Poin Loyalitas
            </span>
            <span className="font-mono text-[11px] text-muted">
              Saldo: {selectedCustomer.loyalty_points} pts ({formatIdr(pointValueIdr)}/pt)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={maxRedeemablePoints}
              disabled={locked || selectedCustomer.loyalty_status === "FROZEN"}
              value={redeemedPoints || ""}
              placeholder="0 poin"
              onChange={(e) => {
                const raw = Math.max(0, Math.floor(Number(e.target.value) || 0));
                onChangeRedeemedPoints(Math.min(maxRedeemablePoints, raw));
              }}
              className="h-8 w-28 rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none disabled:opacity-55"
            />
            <button
              type="button"
              disabled={locked || maxRedeemablePoints <= 0}
              onClick={() => onChangeRedeemedPoints(maxRedeemablePoints)}
              className="h-8 cursor-pointer rounded-lg border border-line-strong bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              Maks ({maxRedeemablePoints})
            </button>
            {redeemedPoints > 0 ? (
              <span className="ml-auto font-mono font-semibold text-positive tabular-nums">
                -{formatIdr(pointsValueIdr)}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
