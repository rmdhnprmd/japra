"use client";

import type { DashboardArApAgingDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

export function ExecutiveArApAgingCard({ aging }: { aging: DashboardArApAgingDto }) {
  const maxBucketValue = Math.max(
    1,
    ...aging.buckets.flatMap((b) => [b.ar_amount, b.ap_amount]),
  );
  const totalOverdueCount = aging.ar_overdue_count + aging.ap_overdue_count;

  return (
    <ErpBentoCard
      title="AR / AP Aging"
      subtitle="Open receivables & payables by due bucket"
      icon="finance"
      iconToneClass="bg-tint-sky text-[var(--tint-ink-sky)]"
      badge={
        <ErpTonePill
          tone={totalOverdueCount > 0 ? "peach" : "mint"}
          className="px-2 tabular-nums"
        >
          {totalOverdueCount > 0 ? `${totalOverdueCount} overdue` : "All current"}
        </ErpTonePill>
      }
      headerHref="/finance/reports"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[14px] bg-surface-2/40 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-muted">
              <ErpLegendDot color="var(--erp-lime)" className="size-1.5" />
              <span>Overdue AR</span>
            </div>
            <p className="mt-1 text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
              {formatCompactIdr(aging.ar_overdue_total)}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {aging.ar_overdue_count} inv · {formatCompactIdr(aging.ar_total)} total
            </p>
          </div>

          <div className="rounded-[14px] bg-surface-2/40 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-muted">
              <ErpLegendDot color="var(--erp-coral)" className="size-1.5" />
              <span>Overdue AP</span>
            </div>
            <p className="mt-1 text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
              {formatCompactIdr(aging.ap_overdue_total)}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {aging.ap_overdue_count} bills · {formatCompactIdr(aging.ap_total)} total
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {aging.buckets.map((bucket) => {
            const arPct = bucket.ar_amount > 0 ? (bucket.ar_amount / maxBucketValue) * 100 : 0;
            const apPct = bucket.ap_amount > 0 ? (bucket.ap_amount / maxBucketValue) * 100 : 0;
            const isAged = bucket.key !== "current";

            return (
              <div
                key={bucket.key}
                className="rounded-[12px] border border-line bg-surface-2/30 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className={isAged ? "font-medium text-ink" : "text-muted"}>
                    {bucket.label}
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span title={`AR: ${formatIdr(bucket.ar_amount)}`} className="text-ink">
                      AR {formatCompactIdr(bucket.ar_amount)}
                    </span>
                    <span title={`AP: ${formatIdr(bucket.ap_amount)}`} className="text-muted">
                      AP {formatCompactIdr(bucket.ap_amount)}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 space-y-1">
                  <ErpProgressBar
                    value={arPct}
                    minVisiblePercent={4}
                    height="xs"
                    trackTone="heatmap"
                    barColor="var(--erp-lime)"
                    hideEmptyFill
                    barClassName="duration-500 ease-out"
                  />
                  <ErpProgressBar
                    value={apPct}
                    minVisiblePercent={4}
                    height="xs"
                    trackTone="heatmap"
                    barColor="var(--erp-coral)"
                    hideEmptyFill
                    barClassName="duration-500 ease-out"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ErpBentoCard>
  );
}
