"use client";

import type { DashboardCashierWorkspaceDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

function formatShortTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function CashierWorkspaceCard({
  workspace,
}: {
  workspace: DashboardCashierWorkspaceDto;
}) {
  const active = workspace.active_shift;

  return (
    <ErpBentoCard
      title="My POS Shift & Variance"
      subtitle={
        active
          ? `${active.shift_number} · ${active.device_name}`
          : "No active POS shift currently open"
      }
      icon="pos"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        active ? (
          <ErpTonePill tone="mint" className="px-2">
            Shift Open
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="lavender" className="px-2">
            Idle
          </ErpTonePill>
        )
      }
      headerHref="/pos"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        {active ? (
          <ErpMetricStrip
            items={[
              {
                id: "sales",
                label: "Live Sales",
                value: formatCompactIdr(active.sales_total),
                sublabel: `${active.orders_count} orders`,
              },
              {
                id: "float",
                label: "Opening Float",
                value: formatCompactIdr(active.opening_cash_float),
                sublabel: `Opened ${formatShortTime(active.opened_at)}`,
              },
              {
                id: "claims",
                label: "Shortage Claims",
                value: workspace.open_shortage_claims_count,
                sublabel:
                  workspace.open_shortage_claims_amount > 0
                    ? formatCompactIdr(workspace.open_shortage_claims_amount)
                    : "None open",
                valueClassName:
                  workspace.open_shortage_claims_count > 0 ? "text-danger-ink" : undefined,
              },
            ]}
          />
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-3">
            <div>
              <p className="text-[13px] font-medium text-ink">Ready to start selling?</p>
              <p className="text-[11.5px] text-muted">
                Open a POS shift to record cash float and transactions.
              </p>
            </div>
            <ErpLinkButton href="/pos" variant="primary" size="xs" rounded="full">
              Open POS
            </ErpLinkButton>
          </div>
        )}

        <div className="space-y-2">
          {workspace.recent_shifts.length === 0 ? (
            <ErpQueueEmpty message="No closed shifts recorded yet." />
          ) : (
            workspace.recent_shifts.map((shift) => {
              const hasVariance = Math.abs(shift.closing_cash_variance) > 0.01;
              const isShortage = shift.closing_cash_variance < -0.01;
              return (
                <ErpQueueRow
                  key={shift.id}
                  dotColorVar={
                    isShortage
                      ? "var(--erp-coral)"
                      : hasVariance
                        ? "var(--erp-tangerine)"
                        : "var(--erp-lime)"
                  }
                  primary={shift.shift_number}
                  secondary={`Closed ${formatShortTime(shift.closed_at)} · ${shift.status.replaceAll("_", " ")}`}
                  value={
                    hasVariance
                      ? `${shift.closing_cash_variance > 0 ? "+" : ""}${formatCompactIdr(shift.closing_cash_variance)}`
                      : "Balanced"
                  }
                  valueClassName={isShortage ? "text-danger-ink" : undefined}
                  statusLabel={isShortage ? "Short" : hasVariance ? "Over" : "OK"}
                  statusTone={isShortage ? "danger" : hasVariance ? "warning" : "mint"}
                  href="/pos"
                />
              );
            })
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
