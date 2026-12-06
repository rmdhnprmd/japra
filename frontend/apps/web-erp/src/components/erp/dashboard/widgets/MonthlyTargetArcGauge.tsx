"use client";

import type { DashboardMonthlyTargetDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { describeSvgArc } from "../../shared/utils/svgGeometry";

const ARC_RADIUS = 68;
const ARC_CX = 88;
const ARC_CY = 84;
const ARC_SWEEP_DEG = 240;
const ARC_START_DEG = 150;
const ARC_END_DEG = ARC_START_DEG + ARC_SWEEP_DEG;
const ARC_LENGTH = (ARC_SWEEP_DEG / 360) * 2 * Math.PI * ARC_RADIUS;
const HORSESHOE_PATH = describeSvgArc(
  ARC_CX,
  ARC_CY,
  ARC_RADIUS,
  ARC_START_DEG,
  ARC_END_DEG,
);

/**
 * 240-degree horseshoe arc gauge paired with Achieved, Remaining, and Target summary figures.
 */
export function MonthlyTargetArcGauge({
  target,
  variant,
}: {
  target: DashboardMonthlyTargetDto;
  variant: "wide" | "compact";
}) {
  const clampedTotalRatio = target.has_target
    ? Math.max(0, Math.min(1, target.achievement_pct / 100))
    : 0;

  const channelSum = target.pos_achieved_amount + target.b2b_achieved_amount;
  const hasChannelSplit = target.pos_achieved_amount > 0 && target.b2b_achieved_amount > 0;
  const posRatio = hasChannelSplit
    ? clampedTotalRatio * (target.pos_achieved_amount / channelSum)
    : clampedTotalRatio;
  const b2bRatio = hasChannelSplit ? Math.max(0, clampedTotalRatio - posRatio) : 0;

  const totalArcLen = clampedTotalRatio * ARC_LENGTH;
  const posArcLen = posRatio * ARC_LENGTH;
  const b2bArcLen = b2bRatio * ARC_LENGTH;

  return (
    <div
      className={
        variant === "wide"
          ? "flex flex-wrap items-center justify-center gap-5 sm:flex-nowrap sm:justify-start"
          : "flex flex-wrap items-center justify-center gap-5 sm:flex-nowrap sm:justify-between"
      }
    >
      <div className="relative flex w-[176px] shrink-0 flex-col items-center">
        <svg
          viewBox="0 0 176 136"
          className="h-[136px] w-[176px] overflow-visible"
          role="img"
          aria-label={
            target.has_target
              ? `Monthly sales target achieved ${target.achievement_pct.toFixed(1)} percent`
              : "Monthly sales target not configured"
          }
        >
          <path
            d={HORSESHOE_PATH}
            fill="none"
            stroke="var(--erp-heatmap-empty)"
            strokeWidth={8}
            strokeLinecap="round"
          />

          {totalArcLen > 0 ? (
            <path
              d={HORSESHOE_PATH}
              fill="none"
              stroke="var(--erp-lime)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={`${posArcLen} ${ARC_LENGTH}`}
              strokeDashoffset={0}
              className="transition-all duration-500 ease-out"
            />
          ) : null}

          {hasChannelSplit && b2bArcLen > 0.5 ? (
            <path
              d={HORSESHOE_PATH}
              fill="none"
              stroke="var(--erp-sky)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={`${b2bArcLen} ${ARC_LENGTH}`}
              strokeDashoffset={-posArcLen}
              className="transition-all duration-500 ease-out"
            />
          ) : null}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-5">
          <span className="text-[32px] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">
            {target.has_target ? `${target.achievement_pct.toFixed(1)}%` : "—"}
          </span>
          <span className="mt-1.5 text-[11px] font-medium text-muted">
            {target.has_target ? "Achieved" : "No target"}
          </span>
        </div>
      </div>

      <div className="min-w-[116px] space-y-3">
        <div title={formatIdr(target.achieved_amount)}>
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <ErpLegendDot color="var(--erp-lime)" shape="square" />
            <span>Achieved</span>
          </div>
          <p className="mt-0.5 text-[17px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
            {formatCompactIdr(target.achieved_amount)}
          </p>
        </div>

        <div title={formatIdr(target.remaining_amount)}>
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <ErpLegendDot color="var(--erp-tangerine)" shape="square" />
            <span>Remaining</span>
          </div>
          <p className="mt-0.5 text-[17px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-muted">
            {target.has_target ? formatCompactIdr(target.remaining_amount) : "—"}
          </p>
        </div>

        <div title={formatIdr(target.target_amount)}>
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <ErpLegendDot color="var(--erp-sky)" shape="square" />
            <span>Target</span>
          </div>
          <p className="mt-0.5 text-[17px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
            {target.has_target ? formatCompactIdr(target.target_amount) : "Not set"}
          </p>
        </div>
      </div>
    </div>
  );
}
