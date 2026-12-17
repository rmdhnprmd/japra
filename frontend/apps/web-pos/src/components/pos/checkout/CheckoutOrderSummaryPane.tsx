"use client";

import type { PosOrderType } from "@japra/api-contract";
import { PosBadge } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { CartLine } from "@/lib/pos/posCheckoutActions";
import { formatIdr, roundRupiah, type calculatePosCartTotals } from "@japra/shared";
import { cn } from "@japra/ui";
import { Receipt, Tag, User } from "lucide-react";

interface CheckoutOrderSummaryPaneProps {
  lines: readonly CartLine[];
  totals: ReturnType<typeof calculatePosCartTotals>;
  discountAmount: number;
  voucherCode?: string | null;
  voucherDiscountAmount?: number;
  redeemedPoints?: number;
  loyaltyRedeemAmount?: number;
  netPayableTotal?: number;
  orderType: PosOrderType;
  orderLabel: string;
  customerName: string | null;
  cashierName: string;
  isTaxInclusive: boolean;
}

const ORDER_TYPE_TONES: Record<PosOrderType, string> = {
  DIRECT: "border-line bg-surface-2 text-muted",
  DINE_IN: "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]",
  TAKEAWAY: "border-[var(--timezone-border)] bg-tint-sky text-[var(--tint-ink-sky)]",
  DELIVERY: "border-line bg-tint-violet text-[var(--tint-ink-violet)]",
};

export function CheckoutOrderSummaryPane({
  lines,
  totals,
  discountAmount,
  voucherCode,
  voucherDiscountAmount = 0,
  redeemedPoints = 0,
  loyaltyRedeemAmount = 0,
  netPayableTotal,
  orderType,
  orderLabel,
  customerName,
  cashierName,
  isTaxInclusive,
}: CheckoutOrderSummaryPaneProps) {
  const m = usePosMessages();

  return (
    <div className="flex flex-col justify-between rounded-[var(--r-card)] border border-line bg-surface-2/65 p-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
              <Receipt className="size-4 text-accent-text" aria-hidden />
              <span>{m.pos.register.checkoutSummaryTitle}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted">Kasir: {cashierName}</p>
          </div>
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
              ORDER_TYPE_TONES[orderType],
            )}
          >
            {m.pos.register.orderTypes[orderType]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <PosBadge tone="neutral" mono={false} icon={<User className="size-3" aria-hidden />}>
            {customerName ?? m.pos.register.defaultCustomer}
          </PosBadge>
          {orderLabel.trim() ? (
            <PosBadge tone="info" mono={false} icon={<Tag className="size-3" aria-hidden />}>
              {orderLabel.trim()}
            </PosBadge>
          ) : null}
        </div>

        <div className="max-h-56 divide-y divide-line overflow-y-auto pr-1">
          {lines.map((line) => {
            const lineSubtotal = Math.max(
              0,
              roundRupiah(line.qty * line.unit_price - line.discount_amount),
            );
            return (
              <div key={`${line.product_id}-${line.uom_name}`} className="py-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {line.qty}× {line.product_name}
                    </p>
                    <p className="font-mono text-[11px] text-muted">
                      {formatIdr(line.unit_price)} /{line.uom_name}
                    </p>
                    {line.note ? (
                      <p className="mt-0.5 text-[11px] italic text-accent-text">
                        &ldquo;{line.note}&rdquo;
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono font-bold text-ink tabular-nums">
                    {formatIdr(lineSubtotal)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs">
        <div className="flex items-center justify-between text-muted">
          <span>{m.pos.register.subtotalLabel}</span>
          <span className="font-mono tabular-nums">{formatIdr(totals.grossSubtotal)}</span>
        </div>
        {discountAmount > 0 ? (
          <div className="flex items-center justify-between text-positive">
            <span>Diskon Manual</span>
            <span className="font-mono tabular-nums">-{formatIdr(discountAmount)}</span>
          </div>
        ) : null}
        {voucherDiscountAmount > 0 ? (
          <div className="flex items-center justify-between text-positive">
            <span>Voucher ({voucherCode})</span>
            <span className="font-mono tabular-nums">-{formatIdr(voucherDiscountAmount)}</span>
          </div>
        ) : null}
        {totals.taxAmount > 0 ? (
          <div className="flex items-center justify-between text-muted">
            <span>
              {m.pos.register.taxLabel} {isTaxInclusive ? "(Inkl.)" : ""}
            </span>
            <span className="font-mono tabular-nums">{formatIdr(totals.taxAmount)}</span>
          </div>
        ) : null}
        {totals.serviceChargeAmount > 0 ? (
          <div className="flex items-center justify-between text-muted">
            <span>{m.pos.register.serviceChargeLabel}</span>
            <span className="font-mono tabular-nums">{formatIdr(totals.serviceChargeAmount)}</span>
          </div>
        ) : null}
        {loyaltyRedeemAmount > 0 ? (
          <div className="flex items-center justify-between text-positive">
            <span>Tukar Poin ({redeemedPoints} pts)</span>
            <span className="font-mono tabular-nums">-{formatIdr(loyaltyRedeemAmount)}</span>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <span className="font-display text-sm font-bold text-ink">{m.pos.register.totalLabel}</span>
          <span className="font-display text-xl font-extrabold text-ink tabular-nums">
            {formatIdr(netPayableTotal ?? totals.grandTotal)}
          </span>
        </div>
      </div>
    </div>
  );
}
