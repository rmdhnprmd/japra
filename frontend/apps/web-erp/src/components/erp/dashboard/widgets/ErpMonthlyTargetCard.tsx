"use client";

import type {
  DashboardMonthlyTargetDto,
  DashboardMonthlyTargetStatus,
} from "@japra/api-contract";
import { TrendingUp } from "lucide-react";
import { useState } from "react";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { MonthlyTargetArcGauge } from "./MonthlyTargetArcGauge";
import { MonthlyTargetBreakdownPanel } from "./MonthlyTargetBreakdownPanel";
import { MonthlyTargetEditorModal } from "./MonthlyTargetEditorModal";

interface ErpMonthlyTargetCardProps {
  target: DashboardMonthlyTargetDto;
  variant?: "wide" | "compact";
  onTargetsUpdated?: () => void;
  className?: string;
}

function renderStatusBadge(status: DashboardMonthlyTargetStatus) {
  switch (status) {
    case "ACHIEVED":
      return <ErpTonePill tone="mint">Target met</ErpTonePill>;
    case "ON_TRACK":
      return <ErpTonePill tone="mint">On track</ErpTonePill>;
    case "AT_RISK":
      return <ErpTonePill tone="peach">At risk</ErpTonePill>;
    case "BEHIND":
      return (
        <ErpStatusBadge tone="danger" className="px-2.5 text-[10.5px] font-semibold">
          Behind pace
        </ErpStatusBadge>
      );
    default:
      return (
        <ErpStatusBadge
          tone="surface"
          className="border-line px-2.5 text-[10.5px] font-medium text-muted"
        >
          No target
        </ErpStatusBadge>
      );
  }
}

/**
 * Monthly Sales Target widget with a thin 240-degree horseshoe arc gauge,
 * stacked KPI breakdown, optional right-side branch/channel pacing bars (wide Executive mode),
 * and end-of-month run-rate projection footer.
 */
export function ErpMonthlyTargetCard({
  target,
  variant = "compact",
  onTargetsUpdated,
  className,
}: ErpMonthlyTargetCardProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const daysText = `${target.days_remaining} ${target.days_remaining === 1 ? "day" : "days"} left`;

  return (
    <>
      <ErpBentoCard
        title="Monthly Target"
        subtitle={`${target.month_label} · ${daysText}`}
        icon="trend"
        iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
        justifyBetween
        className={className}
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            {renderStatusBadge(target.status)}
            {target.can_edit ? (
              <ErpButton
                type="button"
                variant="surface"
                size="xs"
                rounded="full"
                onClick={() => setEditorOpen(true)}
                className="shrink-0 whitespace-nowrap px-3 py-1"
              >
                {target.has_target ? "Edit target" : "Set target"}
              </ErpButton>
            ) : null}
          </div>
        }
      >
        <div
          className={
            variant === "wide"
              ? "mt-5 grid items-center gap-5 lg:grid-cols-[auto_1fr]"
              : "mt-4 flex flex-col justify-center"
          }
        >
          <MonthlyTargetArcGauge target={target} variant={variant} />
          {variant === "wide" ? <MonthlyTargetBreakdownPanel target={target} /> : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2/75 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-ink">
            <TrendingUp
              className="size-3.5 shrink-0 text-[var(--tint-ink-mint)]"
              aria-hidden
            />
            {target.has_target ? (
              <span className="tabular-nums">
                Month-end projection:{" "}
                <strong className="font-semibold">
                  {formatCompactIdr(target.projected_amount)}
                </strong>{" "}
                <span className="text-muted">({target.projected_pct.toFixed(0)}%)</span>
              </span>
            ) : (
              <span className="tabular-nums">
                Projected month-end:{" "}
                <strong className="font-semibold">
                  {formatCompactIdr(target.projected_amount)}
                </strong>
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] tabular-nums text-muted">
            {target.expected_pace_pct.toFixed(0)}% of month elapsed
          </span>
        </div>
      </ErpBentoCard>

      {target.can_edit ? (
        <MonthlyTargetEditorModal
          open={editorOpen}
          target={target}
          onClose={() => setEditorOpen(false)}
          onSaved={() => onTargetsUpdated?.()}
        />
      ) : null}
    </>
  );
}
