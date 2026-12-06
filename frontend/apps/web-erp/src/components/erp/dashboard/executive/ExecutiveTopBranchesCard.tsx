import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import { ErpStatusBox } from "../../shared/ui/ErpStatusBox";
import { ErpBentoCard } from "../widgets/ErpBentoCard";
import { ErpTonePill } from "../widgets/ErpPills";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

interface ExecutiveTopBranchesCardProps {
  topBranches: ExecutiveSummary["top_branches"];
  slaMatrix: ExecutiveSummary["sla_compliance_matrix"];
}

/**
 * Displays top-performing branches over the last 30 days alongside SLA compliance badges.
 */
export function ExecutiveTopBranchesCard({
  topBranches,
  slaMatrix,
}: ExecutiveTopBranchesCardProps) {
  const maxRevenue = Math.max(1, ...topBranches.map((b) => b.revenue_30d));
  const slaByBranch = new Map(slaMatrix.map((row) => [row.branch_id, row]));

  return (
    <ErpBentoCard
      title="Top Branches · 30d & SLA"
      icon="sales"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      headerHref="/approvals"
    >
      <div className="mt-4 space-y-2.5">
        {topBranches.length === 0 ? (
          <ErpStatusBox
            variant="dashed"
            message="No branch revenue yet."
            className="rounded-[14px] border-solid bg-surface-2/35 px-3.5 font-mono text-[11.5px]"
          />
        ) : (
          topBranches.slice(0, 5).map((branch) => {
            const sla = slaByBranch.get(branch.branch_id);
            const pct = Math.max(4, Math.round((branch.revenue_30d / maxRevenue) * 100));
            const healthySla = (sla?.sla_compliance_pct ?? 100) >= 90;

            return (
              <div
                key={branch.branch_id}
                className="rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-ink">
                    {branch.branch_name}{" "}
                    <span className="font-mono text-[10.5px] text-muted">
                      ({branch.branch_code})
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11.5px] font-medium tabular-nums text-ink">
                      {formatIdr(branch.revenue_30d)}
                    </span>
                    {sla ? (
                      <ErpTonePill
                        tone={healthySla ? "mint" : "peach"}
                        className="px-2 text-[10px]"
                      >
                        {sla.sla_compliance_pct}%
                      </ErpTonePill>
                    ) : null}
                  </div>
                </div>
                <ErpProgressBar
                  value={branch.revenue_30d > 0 ? pct : 0}
                  height="xs"
                  trackTone="heatmap"
                  tone="lime"
                  barClassName="duration-500 ease-out"
                  className="mt-2"
                />
              </div>
            );
          })
        )}
      </div>
    </ErpBentoCard>
  );
}
