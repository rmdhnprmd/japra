import type { DashboardSummaryDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../shared/ErpFormPrimitives";
import { ArApSummaryCard } from "./widgets/ArApSummaryCard";
import { ErpActionRowCard, type ErpActionRowItem } from "./widgets/ErpActionRowCard";
import { ErpPillStackedBarChart } from "./widgets/ErpPillStackedBarChart";
import { ErpSegmentedHealthBar } from "./widgets/ErpSegmentedHealthBar";

type BranchManagerSummary = Extract<DashboardSummaryDto, { view_mode: "BRANCH_MANAGER" }>;

export function BranchManagerDashboardView({ summary }: { summary: BranchManagerSummary }) {
  const openAr = summary.kpis.open_ar_balance ?? 0;
  const openAp = summary.kpis.open_ap_balance ?? 0;

  const lowStockItems: ErpActionRowItem[] = summary.critical_stock_items.map((item) => {
    const ratio =
      item.min_reorder_level > 0
        ? Math.round((item.on_hand_qty / item.min_reorder_level) * 100)
        : 0;
    return {
      id: item.product_id,
      primary: item.name,
      secondary: item.sku,
      value: `${item.on_hand_qty} / ${item.min_reorder_level}`,
      toneColorVar: item.on_hand_qty <= 0 ? "var(--erp-coral)" : "var(--erp-tangerine)",
      progressPct: ratio,
      href: "/inventory/products",
    };
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:gap-5 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <ErpPillStackedBarChart
            title="Sales Trend · 14 Days"
            heroMetric={formatIdr(summary.kpis.today_sales_gross)}
            subtitle={`Today Gross · ${summary.branch.timezone}`}
            points={summary.sales_trend_14d ?? []}
          />
        </div>

        <div className="xl:col-span-4">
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
        </div>

        <div className="xl:col-span-4">
          <ArApSummaryCard
            title="Branch AR / AP & Team"
            icon="hr"
            iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
            badgeText="No Salary PII"
            heroMetric={String(summary.kpis.active_staff_count ?? 0)}
            heroCaption={`Active Staff · ${summary.kpis.pending_leave_requests_count ?? 0} pending leave`}
            openAr={openAr}
            openAp={openAp}
            openShortageClaimsCount={summary.kpis.open_shortage_claims_count ?? 0}
            href="/hr/staff"
          />
        </div>
      </div>

      <ErpActionRowCard
        title="Low Stock Alerts"
        icon="inventory"
        iconToneClass="bg-tint-peach text-[var(--tint-ink-peach)]"
        count={summary.kpis.critical_stock_count}
        headerHref="/inventory/products"
        items={lowStockItems}
        emptyCaption="All tracked SKUs sit above reorder levels."
      />
    </div>
  );
}
