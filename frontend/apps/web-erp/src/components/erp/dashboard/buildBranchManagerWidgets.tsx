import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../shared/forms/ErpFormPrimitives";
import type { DashboardWidgetDefinition } from "./customizer/types";
import { ArApSummaryCard } from "./widgets/ArApSummaryCard";
import { BranchInboundQueueCard } from "./widgets/BranchInboundQueueCard";
import { BranchLiveShiftsCard } from "./widgets/BranchLiveShiftsCard";
import { BranchTodayAttendanceCard } from "./widgets/BranchTodayAttendanceCard";
import { BranchTopMovingSkusCard } from "./widgets/BranchTopMovingSkusCard";
import { ProjectsOverviewCard } from "./widgets/ProjectsOverviewCard";
import { ErpMonthlyTargetCard } from "./widgets/ErpMonthlyTargetCard";
import { ErpPaymentMethodMixCard } from "./widgets/ErpPaymentMethodMixCard";
import { ErpPillStackedBarChart } from "./widgets/ErpPillStackedBarChart";
import { ErpSegmentedHealthBar } from "./widgets/ErpSegmentedHealthBar";
import { ErpTrafficHeatmapCard } from "./widgets/ErpTrafficHeatmapCard";
import { ErpKpiRadarCard } from "./widgets/kpi-radar";
import { LowStockAlertsCard } from "./widgets/LowStockAlertsCard";

type BranchManagerSummary = Extract<DashboardSummaryDto, { view_mode: "BRANCH_MANAGER" }>;

export function buildBranchManagerWidgets(
  summary: BranchManagerSummary,
): DashboardWidgetDefinition[] {
  const openAr = summary.kpis.open_ar_balance ?? 0;
  const openAp = summary.kpis.open_ap_balance ?? 0;

  return [
    {
      id: "sales_trend_14d",
      title: "Sales Trend · 14 Days",
      description: "Daily branch gross sales",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ErpPillStackedBarChart
          title="Sales Trend · 14 Days"
          heroMetric={formatIdr(summary.kpis.today_sales_gross)}
          subtitle={`Today Gross · ${summary.branch.timezone}`}
          points={summary.sales_trend_14d ?? []}
        />
      ),
    },
    {
      id: "ops_pos_health",
      title: "Operations & POS Health",
      description: "Pending approvals, orders, and POS sync status",
      category: "Operations",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ErpSegmentedHealthBar
          title="Operations & POS Health"
          icon="pos"
          iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
          badgeText={`${summary.kpis.branch_pending_approvals} pending`}
          heroMetric={
            summary.kpis.last_shift_cash_variance !== null
              ? formatIdr(summary.kpis.last_shift_cash_variance)
              : "No shifts"
          }
          heroCaption="Last Shift Cash Variance"
          segments={[
            {
              key: "approvals",
              label: "Pending Approvals",
              value: summary.kpis.branch_pending_approvals,
              displayValue: String(summary.kpis.branch_pending_approvals),
              colorVar: "var(--accent)",
            },
            {
              key: "orders",
              label: "Pending Sales Orders",
              value: summary.kpis.pending_sales_orders,
              displayValue: String(summary.kpis.pending_sales_orders),
              colorVar: "var(--erp-sky)",
            },
            {
              key: "sync",
              label: "Failed POS Syncs",
              value: summary.kpis.pos_failed_sync_count,
              displayValue: String(summary.kpis.pos_failed_sync_count),
              colorVar: "var(--erp-coral)",
            },
          ]}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <ErpLinkButton
                href="/approvals"
                variant="surface"
                size="xs"
                rounded="full"
                className="px-3 py-1"
              >
                Approvals
              </ErpLinkButton>
              <ErpLinkButton
                href="/pos"
                variant="cta"
                size="xs"
                rounded="full"
                className="px-3 py-1 hover:bg-[var(--cta-hover)] hover:opacity-100"
              >
                Manage Branch POS
              </ErpLinkButton>
            </div>
          }
        />
      ),
    },
    {
      id: "branch_ar_ap_team",
      title: "Branch AR / AP & Team",
      description: "Active staff, leave requests, and branch receivables",
      category: "People & Controls",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <ArApSummaryCard
          title="Branch AR / AP & Team"
          icon="hr"
          iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
          badgeText="Branch Scope"
          heroMetric={String(summary.kpis.active_staff_count ?? 0)}
          heroCaption={`Active Staff · ${summary.kpis.pending_leave_requests_count ?? 0} pending leave`}
          openAr={openAr}
          openAp={openAp}
          openShortageClaimsCount={summary.kpis.open_shortage_claims_count ?? 0}
          href="/hr/staff"
        />
      ),
    },
    {
      id: "live_shifts",
      title: "Live POS Shifts",
      description: "Currently open cashier shifts in this branch",
      category: "Operations",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.live_shifts),
      render: () =>
        summary.live_shifts ? <BranchLiveShiftsCard data={summary.live_shifts} /> : null,
    },
    {
      id: "today_attendance",
      title: "Today's Attendance",
      description: "Branch staff clock-ins and absences",
      category: "People & Controls",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.today_attendance),
      render: () =>
        summary.today_attendance ? (
          <BranchTodayAttendanceCard attendance={summary.today_attendance} />
        ) : null,
    },
    {
      id: "payment_method_mix",
      title: "Payment Method Mix",
      description: "Branch payment channel breakdown",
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
      id: "kpi_radar",
      title: "Branch KPIs",
      description: "Branch performance radar",
      category: "KPI & Sales",
      defaultColSpan: 4,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.kpi_radar),
      render: () =>
        summary.kpi_radar ? (
          <ErpKpiRadarCard title="Branch KPIs" radar={summary.kpi_radar} />
        ) : null,
    },
    {
      id: "pos_traffic_heatmap",
      title: "POS Traffic Heatmap",
      description: "Hourly branch customer traffic",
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
      id: "monthly_sales_target",
      title: "Monthly Sales Target",
      description: "Branch monthly sales target progress",
      category: "KPI & Sales",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.monthly_sales_target),
      render: (colSpan) =>
        summary.monthly_sales_target ? (
          <ErpMonthlyTargetCard
            target={summary.monthly_sales_target}
            variant={colSpan >= 7 ? "wide" : "compact"}
          />
        ) : null,
    },
    {
      id: "low_stock_alerts",
      title: "Low Stock Alerts",
      description: "SKUs below safety stock threshold",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: true,
      render: () => (
        <LowStockAlertsCard
          count={summary.kpis.critical_stock_count}
          items={summary.critical_stock_items}
        />
      ),
    },
    {
      id: "inbound_queue",
      title: "Inbound Queue",
      description: "Incoming purchase orders & transfers",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.inbound_queue),
      render: () =>
        summary.inbound_queue ? <BranchInboundQueueCard queue={summary.inbound_queue} /> : null,
    },
    {
      id: "top_moving_skus",
      title: "Top Moving SKUs",
      description: "Fastest-selling products in this branch",
      category: "Inventory & Purchasing",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.top_moving_skus),
      render: () =>
        summary.top_moving_skus ? <BranchTopMovingSkusCard data={summary.top_moving_skus} /> : null,
    },
    {
      id: "projects_summary",
      title: "Projects & Timesheets",
      description: "Branch projects, billing requests & timesheet approvals",
      category: "Operations",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      available: Boolean(summary.projects_summary),
      render: () =>
        summary.projects_summary ? (
          <ProjectsOverviewCard summary={summary.projects_summary} isManagerView />
        ) : null,
    },
  ];
}
