import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import { ArApSummaryCard } from "../widgets/ArApSummaryCard";
import { ErpArcGauge } from "../widgets/ErpArcGauge";
import { ErpPillStackedBarChart } from "../widgets/ErpPillStackedBarChart";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

export function ExecutiveTopBentoRow({ summary }: { summary: ExecutiveSummary }) {
  const totalSlaItems = summary.sla_compliance_matrix.reduce(
    (sum, row) => sum + row.total_items,
    0,
  );
  const overdueSlaItems = summary.sla_compliance_matrix.reduce(
    (sum, row) => sum + row.overdue_items,
    0,
  );
  const slaPct =
    totalSlaItems > 0
      ? Math.round(((totalSlaItems - overdueSlaItems) / totalSlaItems) * 100)
      : 100;

  const openAr = summary.kpis.open_ar_balance ?? 0;
  const openAp = summary.kpis.open_ap_balance ?? 0;
  const branchCount = summary.cash_by_branch.length;

  return (
    <div className="grid gap-4 lg:gap-5 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <ErpArcGauge
          title="Approval Health"
          percentage={slaPct}
          emptyCaption={totalSlaItems === 0 ? "No active SLA items" : null}
          primaryStatLabel="Escalations"
          primaryStatValue={summary.kpis.escalation_queue_count}
          secondaryStatLabel="Overdue"
          secondaryStatValue={summary.kpis.escalation_overdue_count}
          secondaryAlert={summary.kpis.escalation_overdue_count > 0}
          pillText={`${summary.kpis.overdue_branches_count} overdue ${
            summary.kpis.overdue_branches_count === 1 ? "branch" : "branches"
          }`}
          href="/approvals"
          ctaLabel="Show"
        />
      </div>

      <div className="xl:col-span-4">
        <ErpPillStackedBarChart
          title="Sales Trend · 14 Days"
          heroMetric={formatIdr(summary.kpis.consolidated_sales_30d_gross)}
          subtitle={`30d Gross · Net of tax: ${formatIdr(summary.kpis.consolidated_sales_30d_net)}`}
          points={summary.sales_trend_14d ?? []}
        />
      </div>

      <div className="xl:col-span-4">
        <ArApSummaryCard
          title="Receivables vs. Payables"
          icon="finance"
          iconToneClass="bg-tint-sky text-[var(--tint-ink-sky)]"
          badgeText={`${branchCount} ${branchCount === 1 ? "branch" : "branches"}`}
          heroMetric={formatIdr(summary.kpis.total_cash_bank_balance)}
          heroCaption="Active Cash & Bank"
          openAr={openAr}
          openAp={openAp}
          openShortageClaimsCount={summary.kpis.open_shortage_claims_count ?? 0}
          href="/finance/reports"
        />
      </div>
    </div>
  );
}
