"use client";

import type { DashboardClosingReadinessDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

export function ExecutiveClosingReadinessCard({
  readiness,
}: {
  readiness: DashboardClosingReadinessDto;
}) {
  const statusPill =
    readiness.status === "READY"
      ? { label: "Ready", tone: "mint" as const }
      : readiness.status === "ATTENTION"
        ? { label: "In Progress", tone: "lavender" as const }
        : { label: "Action Needed", tone: "peach" as const };

  const rows = [
    {
      id: "periods",
      label: "Accounting Periods",
      detail: `${readiness.locked_periods_count} locked · ${readiness.open_periods_count} open${
        readiness.reopen_requests_count > 0
          ? ` · ${readiness.reopen_requests_count} reopen`
          : ""
      }`,
      value:
        readiness.reopen_requests_count > 0
          ? `${readiness.reopen_requests_count} flagged`
          : readiness.open_periods_count > 0
            ? `${readiness.open_periods_count} open`
            : "Locked",
      colorVar:
        readiness.reopen_requests_count > 0
          ? "var(--erp-coral)"
          : readiness.open_periods_count > 0
            ? "var(--erp-tangerine)"
            : "var(--erp-lime)",
      href: "/finance/periods",
    },
    {
      id: "reconciliations",
      label: "Bank Reconciliations",
      detail: `${readiness.reconciled_30d_count} reconciled in last 30d`,
      value:
        readiness.unreconciled_banks_count > 0
          ? `${readiness.unreconciled_banks_count} pending`
          : "Matched",
      colorVar:
        readiness.unreconciled_banks_count > 0 ? "var(--erp-coral)" : "var(--erp-lime)",
      href: "/finance/cash-bank",
    },
    {
      id: "payouts",
      label: "Payout Batches",
      detail:
        readiness.pending_payout_batches_count > 0
          ? `${formatCompactIdr(readiness.pending_payout_amount)} queued`
          : "No pending disbursements",
      value:
        readiness.pending_payout_batches_count > 0
          ? `${readiness.pending_payout_batches_count} pending`
          : "Clear",
      colorVar:
        readiness.pending_payout_batches_count > 0 ? "var(--erp-sky)" : "var(--erp-lime)",
      href: "/finance/payouts",
    },
  ];

  return (
    <ErpBentoCard
      title="Closing Readiness"
      subtitle={`Period ${readiness.period_label}`}
      icon="check"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        <ErpTonePill tone={statusPill.tone} className="px-2">
          {statusPill.label}
        </ErpTonePill>
      }
      headerHref="/finance"
    >
      <div className="mt-4 flex flex-col gap-2">
        {rows.map((row) => (
          <div
            key={row.id}
            className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <ErpLegendDot color={row.colorVar} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{row.label}</p>
                <p className="truncate font-mono text-[10.5px] text-muted">{row.detail}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-[11.5px] font-medium tabular-nums text-ink">
                {row.value}
              </span>
              <ErpLinkButton
                href={row.href}
                variant="surface"
                size="xs"
                rounded="full"
                className="bg-surface"
              >
                View
              </ErpLinkButton>
            </div>
          </div>
        ))}
      </div>
    </ErpBentoCard>
  );
}
