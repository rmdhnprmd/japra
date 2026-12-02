import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import { ExecutiveTopBranchesCard } from "./ExecutiveTopBranchesCard";
import { ErpActionRowCard, type ErpActionRowItem } from "../widgets/ErpActionRowCard";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

export function ExecutiveSecondaryBentoRow({ summary }: { summary: ExecutiveSummary }) {
  const liquidityItems: ErpActionRowItem[] = summary.cash_by_branch.map((row) => ({
    id: row.branch_id,
    primary: row.branch_name,
    secondary: row.branch_code,
    value: formatIdr(row.total_balance),
    toneColorVar: "var(--erp-sky)",
  }));

  const alertItems: ErpActionRowItem[] = summary.sod_warnings.map((warn, idx) => ({
    id: `${warn.type}-${idx}`,
    primary: warn.user_name,
    secondary: warn.branch_name ? `${warn.branch_name} · ${warn.summary}` : warn.summary,
    value: warn.type === "ROLE_COMBINATION" ? "SoD" : warn.type,
    toneColorVar: "var(--erp-coral)",
    href: "/workspace/controls",
  }));

  if (summary.kpis.single_owner_overrides_7d > 0) {
    alertItems.unshift({
      id: "single-owner-overrides",
      primary: "Single-Owner Overrides (7d)",
      secondary: "Owner self-approval audit events",
      value: String(summary.kpis.single_owner_overrides_7d),
      toneColorVar: "var(--erp-tangerine)",
      href: "/workspace/activity-log",
    });
  }

  return (
    <div className="grid gap-4 lg:gap-5 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <ErpActionRowCard
          title="Branch Liquidity"
          icon="finance"
          iconToneClass="bg-tint-sky text-[var(--tint-ink-sky)]"
          count={summary.cash_by_branch.length}
          headerHref="/finance/cash-bank"
          items={liquidityItems}
          emptyCaption="No branch cash accounts yet."
        />
      </div>

      <div className="xl:col-span-4">
        <ExecutiveTopBranchesCard
          topBranches={summary.top_branches}
          slaMatrix={summary.sla_compliance_matrix}
        />
      </div>

      <div className="xl:col-span-4">
        <ErpActionRowCard
          title="Control Alerts"
          icon="controls"
          iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
          count={summary.kpis.active_sod_warnings_count}
          headerHref="/workspace/controls"
          items={alertItems}
          emptyCaption="All control checks clear."
        />
      </div>
    </div>
  );
}
