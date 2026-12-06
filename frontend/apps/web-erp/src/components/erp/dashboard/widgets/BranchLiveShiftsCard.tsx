"use client";

import type { DashboardBranchLiveShiftsDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

export function BranchLiveShiftsCard({ data }: { data: DashboardBranchLiveShiftsDto }) {
  return (
    <ErpBentoCard
      title="Live Cashier Shifts"
      subtitle={`${data.closed_today_count} closed today`}
      icon="pos"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        <ErpTonePill
          tone={data.open_shifts_count > 0 ? "mint" : "lavender"}
          className="px-2 tabular-nums"
        >
          {data.open_shifts_count} open
        </ErpTonePill>
      }
      headerHref="/pos"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Active Shift Sales</p>
            <p
              className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-ink"
              title={formatIdr(data.live_sales_total)}
            >
              {formatCompactIdr(data.live_sales_total)}
            </p>
          </div>
          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Opening Float</p>
            <p
              className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] tabular-nums text-ink"
              title={formatIdr(data.active_cash_float)}
            >
              {formatCompactIdr(data.active_cash_float)}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {data.shifts.length === 0 ? (
            <ErpQueueEmpty message="No open cashier shifts right now." />
          ) : (
            data.shifts.map((shift) => (
              <div
                key={shift.id}
                className="flex items-center justify-between gap-2.5 rounded-[12px] border border-line bg-surface-2/35 px-3 py-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ErpLegendDot color="var(--erp-lime)" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[12.5px] font-medium text-ink">
                        {shift.cashier_name}
                      </p>
                      {shift.is_cover_shift ? (
                        <ErpStatusBadge tone="warning" className="px-1.5">
                          Cover
                        </ErpStatusBadge>
                      ) : null}
                    </div>
                    <p className="truncate font-mono text-[10.5px] tabular-nums text-muted">
                      {shift.shift_number} · {shift.orders_count} orders
                    </p>
                  </div>
                </div>
                <span
                  className="shrink-0 font-mono text-[12px] font-medium tabular-nums text-ink"
                  title={formatIdr(shift.sales_total)}
                >
                  {formatCompactIdr(shift.sales_total)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
