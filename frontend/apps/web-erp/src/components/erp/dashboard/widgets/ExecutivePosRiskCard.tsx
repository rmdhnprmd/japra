"use client";

import type { DashboardPosRiskMonitorDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

export function ExecutivePosRiskCard({ monitor }: { monitor: DashboardPosRiskMonitorDto }) {
  const totalFlags =
    monitor.pending_anomalies_count +
    monitor.pending_refunds_count +
    monitor.open_shortage_claims_count;

  return (
    <ErpBentoCard
      title="POS Risk & Exceptions"
      subtitle={`Voids, refunds & audits · Last ${monitor.window_days}d`}
      icon="shieldWarning"
      iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
      badge={
        <ErpTonePill
          tone={totalFlags > 0 ? "peach" : "mint"}
          className="px-2 tabular-nums"
        >
          {totalFlags > 0 ? `${totalFlags} open` : "Clean"}
        </ErpTonePill>
      }
      headerHref="/pos"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Voids ({monitor.window_days}d)</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
              {monitor.voids_count}
              {monitor.revoked_pin_voids_count > 0 ? (
                <span className="ml-1.5 font-mono text-[10px] font-medium text-[var(--erp-coral)]">
                  {monitor.revoked_pin_voids_count} PIN
                </span>
              ) : null}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {formatCompactIdr(monitor.voids_amount)}
            </p>
          </div>

          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Refunds ({monitor.window_days}d)</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
              {monitor.refunds_count}
              {monitor.pending_refunds_count > 0 ? (
                <span className="ml-1.5 font-mono text-[10px] font-medium text-[var(--erp-tangerine)]">
                  {monitor.pending_refunds_count} pend
                </span>
              ) : null}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {formatCompactIdr(monitor.refunds_amount)}
            </p>
          </div>

          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Pending Audits</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
              {monitor.pending_anomalies_count}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {formatCompactIdr(monitor.anomaly_discrepancy_amount)}
            </p>
          </div>

          <div className="rounded-[12px] bg-surface-2/40 px-3 py-2">
            <p className="text-[11px] text-muted">Shortage Claims</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">
              {monitor.open_shortage_claims_count}
            </p>
            <p className="font-mono text-[10.5px] tabular-nums text-muted">
              {formatCompactIdr(monitor.open_shortage_amount)}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          {monitor.recent_alerts.length === 0 ? (
            <ErpQueueEmpty message="No pending POS anomalies or recent refunds." />
          ) : (
            monitor.recent_alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between gap-2 rounded-[12px] border border-line bg-surface-2/30 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <ErpLegendDot
                      color={
                        alert.type === "ANOMALY" ? "var(--erp-coral)" : "var(--erp-tangerine)"
                      }
                      className="size-1.5"
                    />
                    <p className="truncate text-[12px] font-medium text-ink">{alert.title}</p>
                  </div>
                  <p className="truncate font-mono text-[10.5px] text-muted">{alert.branch_name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className="font-mono text-[11.5px] font-medium tabular-nums text-ink"
                    title={formatIdr(alert.amount)}
                  >
                    {formatCompactIdr(alert.amount)}
                  </span>
                  <ErpStatusBadge
                    tone={alert.type === "ANOMALY" ? "danger" : "warning"}
                    className="px-2"
                  >
                    {alert.status}
                  </ErpStatusBadge>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
