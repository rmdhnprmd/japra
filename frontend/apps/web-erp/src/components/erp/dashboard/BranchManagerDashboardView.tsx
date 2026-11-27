import type { DashboardSummaryDto } from "@japra/api-contract";
import Link from "next/link";
import { formatIdr } from "@/lib/workspace/formatters";

type BranchManagerSummary = Extract<DashboardSummaryDto, { view_mode: "BRANCH_MANAGER" }>;

interface BranchManagerDashboardViewProps {
  summary: BranchManagerSummary;
}

export function BranchManagerDashboardView({ summary }: BranchManagerDashboardViewProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Today&apos;s Sales</p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {formatIdr(summary.kpis.today_sales_gross)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">Timezone: {summary.branch.timezone}</p>
        </div>

        <Link
          href="/approvals"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
        >
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Pending Branch Approvals</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.kpis.branch_pending_approvals}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">Primary DB · Zero Payroll PII</p>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Critical Stock</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">{summary.kpis.critical_stock_count}</p>
          <p className="mt-1 font-mono text-[11px] text-muted">Below reorder point</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Last Shift Cash Variance</p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {summary.kpis.last_shift_cash_variance !== null
              ? formatIdr(summary.kpis.last_shift_cash_variance)
              : "No shifts yet"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Failed POS syncs: {summary.kpis.pos_failed_sync_count}
          </p>
        </div>

        <Link
          href="/hr/staff"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 sm:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
                Branch Staff Operations (No Salary Data)
              </p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                {summary.kpis.active_staff_count ?? 0} active staff ·{" "}
                {summary.kpis.pending_leave_requests_count ?? 0} pending leave requests
              </p>
            </div>
            <span className="font-mono text-[11px] text-accent">Open Operational HR →</span>
          </div>
        </Link>

        <Link
          href="/pos"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 sm:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
                POS Hub &amp; Manager Shift Cover
              </p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                Failed syncs: {summary.kpis.pos_failed_sync_count} · Terminals &amp; Anomalies
              </p>
            </div>
            <span className="font-mono text-[11px] text-accent">Manage Branch POS →</span>
          </div>
        </Link>
      </div>

      {summary.critical_stock_items.length > 0 ? (
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Branch Critical Stock</h2>
          <div className="mt-3 divide-y divide-line text-xs">
            {summary.critical_stock_items.map((item) => (
              <div key={item.product_id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-ink">{item.name}</p>
                  <p className="font-mono text-[10.5px] text-muted">{item.sku}</p>
                </div>
                <span className="font-mono text-danger">
                  {item.on_hand_qty} / min {item.min_reorder_level}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
