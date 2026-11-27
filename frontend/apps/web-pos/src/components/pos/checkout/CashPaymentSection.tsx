"use client";

import { PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { formatIdr } from "@japra/shared";
import { CheckCircle2 } from "lucide-react";

interface CashPaymentSectionProps {
  total: number;
  cashTenderedStr: string;
  onChangeCashStr: (val: string) => void;
  change: number;
  isSufficient: boolean;
  busy: boolean;
  onConfirm: () => void;
}

function buildQuickCashOptions(total: number): number[] {
  const candidates = [
    total,
    Math.ceil(total / 5000) * 5000,
    Math.ceil(total / 10000) * 10000,
    50000,
    100000,
  ].filter((v) => v >= total && v > 0);
  return Array.from(new Set(candidates)).slice(0, 4);
}

export function CashPaymentSection({
  total,
  cashTenderedStr,
  onChangeCashStr,
  change,
  isSufficient,
  busy,
  onConfirm,
}: CashPaymentSectionProps) {
  const m = usePosMessages();
  const quickAmounts = buildQuickCashOptions(total);

  return (
    <div className="space-y-3.5">
      <div className="space-y-1.5">
        <label htmlFor="pos-cash-tendered" className="block text-xs font-semibold text-ink">
          {m.pos.register.tenderedLabel}
        </label>
        <input
          id="pos-cash-tendered"
          name="pos_cash_tendered"
          type="number"
          min={0}
          step={1}
          autoFocus
          value={cashTenderedStr}
          onChange={(e) => onChangeCashStr(e.target.value)}
          placeholder="0"
          className="min-h-12 w-full rounded-2xl border border-line-strong bg-surface px-4 font-display text-xl font-extrabold text-ink tabular-nums transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-soft"
        />
      </div>

      {quickAmounts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map((amt, idx) => (
            <button
              key={amt}
              type="button"
              onClick={() => onChangeCashStr(String(amt))}
              className="cursor-pointer rounded-full border border-line bg-surface-2 px-3 py-1.5 font-mono text-[11px] font-semibold text-ink transition hover:border-accent-border hover:bg-accent-soft hover:text-accent-text"
            >
              {idx === 0 && amt === total ? `${m.pos.register.exactCash} · ${formatIdr(amt)}` : formatIdr(amt)}
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
          isSufficient
            ? "border-[var(--positive-border)] bg-tint-mint text-[var(--tint-ink-mint)]"
            : "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]"
        }`}
      >
        <span className="text-xs font-semibold">
          {isSufficient ? m.pos.register.changeLabel : "Nominal Tunai Kurang"}
        </span>
        <span className="font-display text-lg font-extrabold tabular-nums">
          {formatIdr(isSufficient ? change : Math.abs(change))}
        </span>
      </div>

      <PosButton
        variant="primary"
        size="lg"
        loading={busy}
        disabled={!isSufficient || busy}
        leftIcon={<CheckCircle2 className="size-4" aria-hidden />}
        onClick={onConfirm}
        className="w-full"
      >
        {m.pos.register.confirmCashPayment}
      </PosButton>
    </div>
  );
}
