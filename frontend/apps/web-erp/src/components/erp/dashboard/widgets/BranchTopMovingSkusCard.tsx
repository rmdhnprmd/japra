"use client";

import type { DashboardBranchTopSkusDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

export function BranchTopMovingSkusCard({ data }: { data: DashboardBranchTopSkusDto }) {
  const maxQty = Math.max(1, ...data.items.map((i) => i.qty_sold));

  return (
    <ErpBentoCard
      title={`Top Moving SKUs · ${data.window_days}d`}
      subtitle={`${data.total_units.toLocaleString()} units · ${formatCompactIdr(data.total_revenue)}`}
      icon="trend"
      iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
      badge={
        <ErpTonePill className="px-2 tabular-nums">
          Top {data.items.length}
        </ErpTonePill>
      }
      headerHref="/inventory"
      justifyBetween
    >
      <div className="mt-4 flex-1 space-y-2">
        {data.items.length === 0 ? (
          <ErpQueueEmpty message={`No POS items sold in the last ${data.window_days} days.`} />
        ) : (
          data.items.map((item, idx) => {
            const barPct = item.qty_sold > 0 ? (item.qty_sold / maxQty) * 100 : 0;
            const lowStock = item.on_hand_qty <= 5;
            return (
              <div
                key={item.product_id}
                className="rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[13px] font-medium text-ink">
                        <span className="mr-1 font-mono text-[11px] tabular-nums text-muted">
                          {idx + 1}.
                        </span>
                        {item.name}
                      </p>
                      <ErpStatusBadge
                        tone={lowStock ? "danger" : "neutral"}
                        className="shrink-0 px-1.5 tabular-nums"
                      >
                        {item.on_hand_qty} left
                      </ErpStatusBadge>
                    </div>
                    <p className="truncate font-mono text-[10.5px] text-muted">
                      {item.sku} · {formatCompactIdr(item.revenue)}
                    </p>
                  </div>
                  <span
                    className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-ink"
                    title={formatIdr(item.revenue)}
                  >
                    {item.qty_sold.toLocaleString()} qty
                  </span>
                </div>
                <ErpProgressBar
                  value={barPct}
                  minVisiblePercent={4}
                  height="xs"
                  trackTone="heatmap"
                  barColor={idx === 0 ? "var(--erp-lime)" : "var(--erp-sky)"}
                  hideEmptyFill
                  barClassName="duration-500 ease-out"
                  className="mt-1.5"
                />
              </div>
            );
          })
        )}
      </div>
    </ErpBentoCard>
  );
}
