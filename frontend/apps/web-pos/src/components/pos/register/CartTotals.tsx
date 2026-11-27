"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import { formatIdr, type calculatePosCartTotals } from "@japra/shared";

interface CartTotalsProps {
  totals: ReturnType<typeof calculatePosCartTotals>;
  discountAmount: number;
  isTaxInclusive: boolean;
  onChangeDiscount: (amt: number) => void;
}

export function CartTotals({
  totals,
  discountAmount,
  isTaxInclusive,
  onChangeDiscount,
}: CartTotalsProps) {
  const m = usePosMessages();

  return (
    <div className="space-y-1.5 border-t border-line pt-3 text-xs">
      <div className="flex items-center justify-between text-muted">
        <span>{m.pos.register.subtotalLabel}</span>
        <span className="font-mono font-medium text-ink tabular-nums">
          {formatIdr(totals.grossSubtotal)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="pos-cart-discount" className="text-muted">
          {m.pos.register.discountCart}
        </label>
        <input
          id="pos-cart-discount"
          name="pos_cart_discount"
          type="number"
          min={0}
          step={1}
          value={discountAmount === 0 ? "" : discountAmount}
          onChange={(e) => onChangeDiscount(Math.max(0, Number(e.target.value) || 0))}
          placeholder="0"
          className="h-8 w-28 rounded-full border border-line-strong bg-surface-2 px-3 text-right font-mono text-xs font-semibold text-ink tabular-nums focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent-soft"
        />
      </div>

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

      <div className="flex items-baseline justify-between border-t border-line pt-2.5">
        <span className="font-display text-sm font-bold text-ink">{m.pos.register.totalLabel}</span>
        <span className="font-display text-xl font-extrabold tracking-tight text-ink tabular-nums">
          {formatIdr(totals.grandTotal)}
        </span>
      </div>
    </div>
  );
}
