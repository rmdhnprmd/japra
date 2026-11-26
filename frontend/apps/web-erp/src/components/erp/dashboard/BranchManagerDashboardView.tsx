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
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Penjualan Hari Ini</p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {formatIdr(summary.kpis.today_sales_gross)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">Timezone: {summary.branch.timezone}</p>
        </div>

        <Link
          href="/approvals"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
        >
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Approval Cabang Pending</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.kpis.branch_pending_approvals}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">Primary DB · Nol Payroll PII</p>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Stok Kritis</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">{summary.kpis.critical_stock_count}</p>
          <p className="mt-1 font-mono text-[11px] text-muted">Di bawah titik reorder</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Selisih Kas Shift Terakhir</p>
          <p className="mt-2 font-display text-xl font-semibold text-ink">
            {summary.kpis.last_shift_cash_variance !== null
              ? formatIdr(summary.kpis.last_shift_cash_variance)
              : "Belum ada shift"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Failed sync POS: {summary.kpis.pos_failed_sync_count}
          </p>
        </div>

        <Link
          href="/hr/staff"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 sm:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
                Operasional Staf Cabang (Nol Data Gaji)
              </p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                {summary.kpis.active_staff_count ?? 0} staf aktif ·{" "}
                {summary.kpis.pending_leave_requests_count ?? 0} cuti menunggu
              </p>
            </div>
            <span className="font-mono text-[11px] text-accent">Buka HR Operasional →</span>
          </div>
        </Link>

        <Link
          href="/pos"
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 sm:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
                POS Hub &amp; Cover Shift Manajer
              </p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">
                Sync gagal: {summary.kpis.pos_failed_sync_count} · Terminal &amp; Anomali
              </p>
            </div>
            <span className="font-mono text-[11px] text-accent">Kelola POS Cabang →</span>
          </div>
        </Link>
      </div>

      {summary.critical_stock_items.length > 0 ? (
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Daftar Stok Kritis Cabang</h2>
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
