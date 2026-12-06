import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import type { DashboardWidgetDefinition } from "../customizer/types";
import { ArApSummaryCard } from "../widgets/ArApSummaryCard";
import { ErpActionRowCard, type ErpActionRowItem } from "../widgets/ErpActionRowCard";
import { ErpMonthlyTargetCard } from "../widgets/ErpMonthlyTargetCard";
import { ErpPaymentMethodMixCard } from "../widgets/ErpPaymentMethodMixCard";
import { ErpPillStackedBarChart } from "../widgets/ErpPillStackedBarChart";
import { ErpTrafficHeatmapCard } from "../widgets/ErpTrafficHeatmapCard";
import { ExecutiveArApAgingCard } from "../widgets/ExecutiveArApAgingCard";
import { ExecutiveClosingReadinessCard } from "../widgets/ExecutiveClosingReadinessCard";
import { ExecutivePosRiskCard } from "../widgets/ExecutivePosRiskCard";
import { ExecutiveTopProductsCard } from "../widgets/ExecutiveTopProductsCard";
import { ErpKpiRadarCard } from "../widgets/kpi-radar";
import { ExecutiveApprovalHealthCard } from "./ExecutiveApprovalHealthCard";
import { ExecutivePeopleStrip } from "./ExecutivePeopleStrip";
import { ExecutiveTopBranchesCard } from "./ExecutiveTopBranchesCard";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

export function buildExecutiveWidgets(
  summary: ExecutiveSummary,
  onTargetsUpdated?: () => void,
): DashboardWidgetDefinition[] {
  const openAr = summary.kpis.open_ar_balance ?? 0;
  const openAp = summary.kpis.open_ap_balance ?? 0;
  const branchCount = summary.cash_by_branch.length;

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

  return [
    {
      id: "kpi_radar",
      title: "Business KPIs",
      description: "Multi-axis executive health radar",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.kpi_radar),
      render: () =>
        summary.kpi_radar ? (
          <ErpKpiRadarCard title="Business KPIs" radar={summary.kpi_radar} />
        ) : null,
    },
    {
      id: "sales_trend_14d",
      title: "Sales Trend · 14 Days",
      description: "Daily consolidated gross & net sales",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ErpPillStackedBarChart
          title="Sales Trend · 14 Days"
          heroMetric={formatIdr(summary.kpis.consolidated_sales_30d_gross)}
          subtitle={`30d Gross · Net of tax: ${formatIdr(summary.kpis.consolidated_sales_30d_net)}`}
          points={summary.sales_trend_14d ?? []}
        />
      ),
    },
    {
      id: "ar_ap_summary",
      title: "Receivables vs. Payables",
      description: "Active cash, open AR/AP, and shortage claims",
      category: "Finance",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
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
      ),
    },
    {
      id: "top_branches",
      title: "Top Branches",
      description: "30-day revenue ranking & SLA compliance",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ExecutiveTopBranchesCard
          topBranches={summary.top_branches}
          slaMatrix={summary.sla_compliance_matrix}
        />
      ),
    },
    {
      id: "monthly_sales_target",
      title: "Monthly Sales Target",
      description: "Branch target progress & monthly goal editor",
      category: "KPI & Sales",
      defaultColSpan: 8,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.monthly_sales_target),
      render: (colSpan) =>
        summary.monthly_sales_target ? (
          <ErpMonthlyTargetCard
            target={summary.monthly_sales_target}
            variant={colSpan >= 7 ? "wide" : "compact"}
            onTargetsUpdated={onTargetsUpdated}
          />
        ) : null,
    },
    {
      id: "approval_health",
      title: "Approval Health",
      description: "Escalation queues and overdue SLA items",
      category: "People & Controls",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => <ExecutiveApprovalHealthCard summary={summary} />,
    },
    {
      id: "pos_traffic_heatmap",
      title: "POS Traffic Heatmap",
      description: "Hourly transaction volume across weekdays",
      category: "Operations",
      defaultColSpan: 8,
      minColSpan: 6,
      maxColSpan: 12,
      available: Boolean(summary.pos_traffic_heatmap),
      render: () =>
        summary.pos_traffic_heatmap ? (
          <ErpTrafficHeatmapCard heatmap={summary.pos_traffic_heatmap} />
        ) : null,
    },
    {
      id: "branch_liquidity",
      title: "Branch Liquidity",
      description: "Cash & bank balances per branch",
      category: "Finance",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ErpActionRowCard
          title="Branch Liquidity"
          icon="finance"
          iconToneClass="bg-tint-sky text-[var(--tint-ink-sky)]"
          count={summary.cash_by_branch.length}
          headerHref="/finance/cash-bank"
          items={liquidityItems}
          emptyCaption="No branch cash accounts yet."
        />
      ),
    },
    {
      id: "control_alerts",
      title: "Control Alerts",
      description: "Active SoD warnings and owner overrides",
      category: "People & Controls",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ErpActionRowCard
          title="Control Alerts"
          icon="controls"
          iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
          count={summary.kpis.active_sod_warnings_count}
          headerHref="/workspace/controls"
          items={alertItems}
          emptyCaption="No control alerts."
        />
      ),
    },
    {
      id: "top_products_30d",
      title: "Top Products · 30d",
      description: "Best-selling SKUs by revenue & volume",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.top_products_30d),
      render: () =>
        summary.top_products_30d ? (
          <ExecutiveTopProductsCard data={summary.top_products_30d} />
        ) : null,
    },
    {
      id: "payment_method_mix",
      title: "Payment Method Mix",
      description: "Cash, QRIS, card, and transfer share",
      category: "Finance",
      defaultColSpan: 4,
      minColSpan: 3,
      maxColSpan: 12,
      available: Boolean(summary.payment_method_mix),
      render: () =>
        summary.payment_method_mix ? (
          <ErpPaymentMethodMixCard mix={summary.payment_method_mix} />
        ) : null,
    },
    {
      id: "ar_ap_aging",
      title: "AR / AP Aging",
      description: "Receivable and payable aging buckets",
      category: "Finance",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.ar_ap_aging),
      render: () =>
        summary.ar_ap_aging ? (
          <ExecutiveArApAgingCard aging={summary.ar_ap_aging} />
        ) : null,
    },
    {
      id: "pos_risk_monitor",
      title: "POS Risk Monitor",
      description: "Offline sync anomalies and shift variances",
      category: "Operations",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.pos_risk_monitor),
      render: () =>
        summary.pos_risk_monitor ? (
          <ExecutivePosRiskCard monitor={summary.pos_risk_monitor} />
        ) : null,
    },
    {
      id: "closing_readiness",
      title: "Closing Readiness",
      description: "Accounting period lock checklist & blockers",
      category: "Finance",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.closing_readiness),
      render: () =>
        summary.closing_readiness ? (
          <ExecutiveClosingReadinessCard readiness={summary.closing_readiness} />
        ) : null,
    },
    {
      id: "people_strip",
      title: "People & Payroll",
      description: "Active staff, pending payroll batches, and auditor sign-off",
      category: "People & Controls",
      defaultColSpan: 12,
      minColSpan: 6,
      maxColSpan: 12,
      available: summary.kpis.active_employees_count !== undefined,
      render: () => <ExecutivePeopleStrip summary={summary} />,
    },
  ];
}
