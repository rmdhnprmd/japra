"use client";

import type { DashboardMonthlyTargetDto } from "@japra/api-contract";
import { formatCompactIdr, formatIdr } from "@/lib/workspace/formatters";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpProgressBar, type ErpProgressSegment } from "../../shared/ui/ErpProgressBar";

interface BreakdownRow {
  key: string;
  label: string;
  sublabel: string;
  valueText: string;
  fullValueText: string;
  segments: ErpProgressSegment[];
}

function buildBreakdownRows(target: DashboardMonthlyTargetDto): BreakdownRow[] {
  if (target.branches.length > 1) {
    return target.branches.slice(0, 3).map((branch) => {
      const pct = branch.target_amount > 0 ? Math.min(100, branch.achievement_pct) : 0;
      const branchTotal = branch.pos_amount + branch.b2b_amount;
      const posShare =
        branchTotal > 0 && branch.pos_amount > 0 && branch.b2b_amount > 0
          ? pct * (branch.pos_amount / branchTotal)
          : pct;
      const b2bShare = Math.max(0, pct - posShare);

      return {
        key: branch.branch_id,
        label: branch.branch_name,
        sublabel:
          branch.target_amount > 0
            ? `${branch.branch_code} · ${branch.achievement_pct.toFixed(1)}% of ${formatCompactIdr(branch.target_amount)}`
            : `${branch.branch_code} · No target set`,
        valueText: formatCompactIdr(branch.achieved_amount),
        fullValueText: `${formatIdr(branch.achieved_amount)} / ${formatIdr(branch.target_amount)}`,
        segments: [
          { value: posShare, color: "var(--erp-lime)" },
          ...(b2bShare > 0 ? [{ value: b2bShare, color: "var(--erp-sky)" }] : []),
        ],
      };
    });
  }

  return [
    {
      key: "pos",
      label: "POS Retail",
      sublabel:
        target.achieved_amount > 0
          ? `${Math.round((target.pos_achieved_amount / target.achieved_amount) * 100)}% of MTD sales`
          : "POS orders",
      valueText: formatCompactIdr(target.pos_achieved_amount),
      fullValueText: formatIdr(target.pos_achieved_amount),
      segments: [
        {
          value: target.has_target
            ? Math.min(100, (target.pos_achieved_amount / target.target_amount) * 100)
            : target.achieved_amount > 0
              ? (target.pos_achieved_amount / target.achieved_amount) * 100
              : 0,
          color: "var(--erp-lime)",
        },
      ],
    },
    {
      key: "b2b",
      label: "B2B Invoices",
      sublabel:
        target.achieved_amount > 0
          ? `${Math.round((target.b2b_achieved_amount / target.achieved_amount) * 100)}% of MTD sales`
          : "B2B invoices (net)",
      valueText: formatCompactIdr(target.b2b_achieved_amount),
      fullValueText: formatIdr(target.b2b_achieved_amount),
      segments: [
        {
          value: target.has_target
            ? Math.min(100, (target.b2b_achieved_amount / target.target_amount) * 100)
            : target.achieved_amount > 0
              ? (target.b2b_achieved_amount / target.achieved_amount) * 100
              : 0,
          color: "var(--erp-sky)",
        },
      ],
    },
    {
      key: "projection",
      label: "Run-Rate Projection",
      sublabel: target.has_target
        ? `${target.projected_pct.toFixed(1)}% of monthly target`
        : `Based on ${target.days_elapsed}/${target.days_in_month} days`,
      valueText: formatCompactIdr(target.projected_amount),
      fullValueText: formatIdr(target.projected_amount),
      segments: [
        {
          value: target.has_target
            ? Math.min(100, target.projected_pct)
            : target.expected_pace_pct,
          color:
            target.status === "BEHIND"
              ? "var(--erp-coral)"
              : target.status === "AT_RISK"
                ? "var(--erp-tangerine)"
                : "var(--erp-lime)",
        },
      ],
    },
  ];
}

/**
 * Right-side branch or channel pacing breakdown rendered in the wide Executive mode of `ErpMonthlyTargetCard`.
 */
export function MonthlyTargetBreakdownPanel({
  target,
}: {
  target: DashboardMonthlyTargetDto;
}) {
  const showBranchBreakdown = target.branches.length > 1;
  const hasChannelSplit = target.pos_achieved_amount > 0 && target.b2b_achieved_amount > 0;
  const rows = buildBreakdownRows(target);

  return (
    <div className="min-w-0 space-y-4 lg:border-l lg:border-line lg:pl-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-ink">
          {showBranchBreakdown ? "Branch Target Pacing" : "Channel & Run-Rate Pacing"}
        </p>
        {hasChannelSplit ? (
          <div className="flex items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <ErpLegendDot color="var(--erp-lime)" shape="square" />
              POS
            </span>
            <span className="inline-flex items-center gap-1">
              <ErpLegendDot color="var(--erp-sky)" shape="square" />
              B2B
            </span>
          </div>
        ) : null}
      </div>

      <div className="space-y-3.5">
        {rows.map((row) => (
          <div key={row.key} title={row.fullValueText}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[18px] font-medium leading-none tracking-[-0.02em] tabular-nums text-ink">
                {row.valueText}
              </span>
              <div className="min-w-0 text-right">
                <span className="block truncate text-[12px] font-medium text-ink">
                  {row.label}
                </span>
                <span className="block truncate font-mono text-[10.5px] tabular-nums text-muted">
                  {row.sublabel}
                </span>
              </div>
            </div>

            <ErpProgressBar
              segments={row.segments}
              height="sm"
              trackTone="heatmap"
              barClassName="duration-500 ease-out"
              className="mt-1.5 h-[5px]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
