"use client";

import type { DashboardPaymentMethodMixDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";
import { ErpSegmentedBar } from "./ErpSegmentedHealthBar";

const METHOD_COLORS: Record<string, string> = {
  CASH: "var(--erp-lime)",
  QRIS: "var(--accent)",
  CARD: "var(--erp-sky)",
  TRANSFER: "var(--erp-tangerine)",
  EWALLET: "var(--erp-chartreuse)",
  SPLIT: "var(--erp-coral)",
  OTHER: "var(--muted)",
};

interface ErpPaymentMethodMixCardProps {
  mix: DashboardPaymentMethodMixDto;
  href?: string;
}

export function ErpPaymentMethodMixCard({
  mix,
  href = "/pos",
}: ErpPaymentMethodMixCardProps) {
  const hasData = mix.methods.length > 0 && mix.total_amount > 0;

  return (
    <ErpBentoCard
      title="Payment Method Mix"
      subtitle={`POS checkout · Last ${mix.window_days}d`}
      icon="billing"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        <ErpTonePill className="px-2 tabular-nums">
          {mix.total_orders.toLocaleString()} orders
        </ErpTonePill>
      }
      headerHref={href}
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
              {formatCompactIdr(mix.total_amount)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted">
              {formatIdr(mix.total_amount)}
            </span>
          </div>

          <ErpSegmentedBar
            ariaLabel="POS payment method share"
            items={
              hasData
                ? mix.methods
                    .filter((m) => m.amount > 0)
                    .map((m) => ({
                      key: m.key,
                      widthPct: Math.max(4, m.share_pct),
                      color: METHOD_COLORS[m.key] ?? "var(--muted)",
                      title: `${m.label}: ${m.share_pct}% (${formatIdr(m.amount)})`,
                    }))
                : []
            }
          />
        </div>

        {!hasData ? (
          <ErpQueueEmpty message={`No POS transactions in the last ${mix.window_days} days.`} />
        ) : (
          <div className="space-y-2">
            {mix.methods.map((m) => {
              const color = METHOD_COLORS[m.key] ?? "var(--muted)";
              return (
                <div
                  key={m.key}
                  className={`flex items-center justify-between gap-3 rounded-[12px] bg-surface-2/35 px-3 py-2 ${
                    m.orders_count === 0 ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ErpLegendDot color={color} />
                    <span className="truncate text-[12.5px] font-medium text-ink">{m.label}</span>
                    <span className="font-mono text-[10.5px] tabular-nums text-muted">
                      {m.orders_count} tx
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11.5px] tabular-nums">
                    <span className="text-muted">{m.share_pct.toFixed(1)}%</span>
                    <span className="font-medium text-ink">{formatCompactIdr(m.amount)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ErpBentoCard>
  );
}
