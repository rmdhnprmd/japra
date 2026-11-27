import type { DashboardSummaryDto } from "@japra/api-contract";
import { Inbox, ShieldAlert, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { formatIdr } from "@/lib/workspace/formatters";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

interface ExecutiveDashboardViewProps {
  summary: ExecutiveSummary;
}

export function ExecutiveDashboardView({ summary }: ExecutiveDashboardViewProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <TrendingUp className="size-3.5 text-accent" aria-hidden />
            <span>30-Day Sales</span>
          </p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {formatIdr(summary.kpis.consolidated_sales_30d_gross)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Net of tax: {formatIdr(summary.kpis.consolidated_sales_30d_net)}
          </p>
        </div>

        <Link
          href="/approvals"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
        >
          <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <Inbox className="size-3.5 text-accent" aria-hidden />
            <span>Escalation Queue</span>
          </p>
          <p
            className={`mt-2 font-display text-2xl font-semibold ${
              summary.kpis.escalation_overdue_count > 0 ? "text-danger" : "text-ink"
            }`}
          >
            {summary.kpis.escalation_queue_count}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Overdue: {summary.kpis.escalation_overdue_count} · Primary DB
          </p>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <Wallet className="size-3.5 text-positive" aria-hidden />
            <span>Active Cash &amp; Bank</span>
          </p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {formatIdr(summary.kpis.total_cash_bank_balance)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {summary.cash_by_branch.length} active {summary.cash_by_branch.length === 1 ? "branch" : "branches"}
          </p>
        </div>

        <Link
          href="/workspace/controls"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
        >
          <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <ShieldAlert className="size-3.5 text-warning" aria-hidden />
            <span>SoD Warnings</span>
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.kpis.active_sod_warnings_count}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            7d overrides: {summary.kpis.single_owner_overrides_7d}
          </p>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Overdue SLA Branches</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.kpis.overdue_branches_count}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">Cross-branch SLA compliance</p>
        </div>
      </div>

      {summary.kpis.active_employees_count !== undefined ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            href="/hr/staff"
            className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
          >
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Active Employees</p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-ink">
              {summary.kpis.active_employees_count}
            </p>
          </Link>
          <Link
            href="/hr/payroll"
            className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
          >
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Active Payroll Batches</p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-ink">
              {summary.kpis.pending_payroll_batches_count ?? 0}
            </p>
          </Link>
          <Link
            href="/hr/payroll"
            className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
          >
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
              Awaiting External Auditor
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-ink">
              {summary.kpis.awaiting_auditor_oversight_count ?? 0}
            </p>
          </Link>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Cash &amp; Bank by Branch</h2>
          <div className="mt-3 divide-y divide-line text-xs">
            {summary.cash_by_branch.length === 0 ? (
              <p className="py-2 text-muted">No branch cash or bank accounts yet.</p>
            ) : (
              summary.cash_by_branch.map((row) => (
                <div key={row.branch_id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-ink">{row.branch_name}</p>
                    <p className="font-mono text-[10.5px] text-muted">{row.branch_code}</p>
                  </div>
                  <span className="font-mono font-semibold text-ink">{formatIdr(row.total_balance)}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Branch Approval SLA Compliance</h2>
          <div className="mt-3 divide-y divide-line text-xs">
            {summary.sla_compliance_matrix.map((row) => (
              <div key={row.branch_id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium text-ink">{row.branch_name}</p>
                  <p className="font-mono text-[10.5px] text-muted">
                    {row.total_items} items · {row.overdue_items} overdue
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    row.sla_compliance_pct >= 90
                      ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                      : "bg-tint-peach text-[var(--tint-ink-peach)]"
                  }`}
                >
                  {row.sla_compliance_pct}%
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
