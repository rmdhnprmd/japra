"use client";

import type { DashboardSummaryDto, StructuredBlockPayload } from "@japra/api-contract";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileSearch,
  Inbox,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { purgeOnboardingSampleData } from "@/lib/onboarding/onboardingClient";
import {
  extractApiErrorMessage,
  fetchDashboardSummary,
  isStructuredBlockPayload,
} from "@/lib/workspace/workspaceClient";

function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function DashboardPage() {
  const { context, selectedScope: selectedBranchId, refreshContext } = useWorkspaceContext();
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetchDashboardSummary(selectedBranchId);
      if (!active) return;
      if (res.ok) {
        setSummary(res.data);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [selectedBranchId]);

  if (!context) return null;

  const { user, tenant } = context;

  function handlePurgeSampleData() {
    setNotice(null);
    setBlockPayload(null);
    startTransition(async () => {
      const res = await purgeOnboardingSampleData();
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setNotice(extractApiErrorMessage(res.data, "Gagal menghapus data sampel."));
        }
        return;
      }
      setNotice(`Data sampel berhasil dibersihkan (${res.data.total_deleted_rows} baris dihapus secara atomik).`);
      await refreshContext();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
            {summary?.view_mode === "EXECUTIVE_TA"
              ? "Executive Workspace Overview"
              : summary?.view_mode === "BRANCH_MANAGER"
                ? `Branch Overview · ${summary.branch.name}`
                : "Operational Workspace Overview"}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
            Selamat datang, {user.full_name}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {tenant?.legal_name} · {tenant?.entity_type} · Profil SoD {tenant?.sod_profile} · Analytics:{" "}
            <span className="font-mono text-ink">{summary?.analytics_connection ?? context.connection}</span>
          </p>
        </div>

        {user.is_tenant_admin && tenant?.status === "TRIAL" && tenant.has_sample_data ? (
          <button
            type="button"
            disabled={isPending}
            onClick={handlePurgeSampleData}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-warning/40 bg-tint-peach px-3.5 text-xs font-semibold text-[var(--tint-ink-peach)] transition hover:opacity-90 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>{isPending ? "Menghapus..." : "Hapus Data Sampel Trial (1-Klik)"}</span>
          </button>
        ) : null}
      </div>

      {blockPayload ? (
        <StructuredBlockBanner payload={blockPayload} onDismiss={() => setBlockPayload(null)} />
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-positive/35 bg-tint-mint px-4 py-3 text-xs text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Gate 2 High Escalation Volume Smart Recommendation Banner (PRD 03 §6.2) */}
      {summary?.view_mode === "EXECUTIVE_TA" && summary.escalation_telemetry.show_high_escalation_banner ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/45 bg-tint-peach px-4 py-3.5 text-xs text-[var(--tint-ink-peach)]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Telemetri Eskalasi Tinggi (&gt; 15 item/hari selama 3 hari kerja)</p>
              <p className="mt-0.5">{summary.escalation_telemetry.recommendation}</p>
            </div>
          </div>
          <Link
            href="/workspace/controls"
            className="inline-flex min-h-8 items-center rounded-lg bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            Sesuaikan Batas Manajer
          </Link>
        </div>
      ) : null}

      {loading || !summary ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-xs text-muted">
          Memuat KPI real-time &amp; agregasi analitik...
        </div>
      ) : summary.view_mode === "EXECUTIVE_TA" ? (
        <>
          {/* Executive TA KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
                <TrendingUp className="size-3.5 text-accent" aria-hidden />
                <span>Penjualan 30 Hari</span>
              </p>
              <p className="mt-2 font-display text-xl font-semibold text-ink">
                {formatIdr(summary.kpis.consolidated_sales_30d_gross)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                Netto pajak: {formatIdr(summary.kpis.consolidated_sales_30d_net)}
              </p>
            </div>

            <Link
              href="/approvals"
              className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
            >
              <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
                <Inbox className="size-3.5 text-accent" aria-hidden />
                <span>Antrean Eskalasi</span>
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
                <span>Kas &amp; Bank Aktif</span>
              </p>
              <p className="mt-2 font-display text-xl font-semibold text-ink">
                {formatIdr(summary.kpis.total_cash_bank_balance)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                {summary.cash_by_branch.length} cabang aktif
              </p>
            </div>

            <Link
              href="/workspace/controls"
              className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
            >
              <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
                <ShieldAlert className="size-3.5 text-warning" aria-hidden />
                <span>Peringatan SoD</span>
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-ink">
                {summary.kpis.active_sod_warnings_count}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                Override 7h: {summary.kpis.single_owner_overrides_7d}
              </p>
            </Link>

            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Cabang Lewat SLA</p>
              <p className="mt-2 font-display text-2xl font-semibold text-ink">
                {summary.kpis.overdue_branches_count}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted">
                SLA kepatuhan lintas cabang
              </p>
            </div>
          </div>

          {/* Cash by Branch + SLA Compliance Matrix */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="font-display text-sm font-semibold text-ink">Kas &amp; Bank per Cabang</h2>
              <div className="mt-3 divide-y divide-line text-xs">
                {summary.cash_by_branch.length === 0 ? (
                  <p className="py-2 text-muted">Belum ada akun kas/bank cabang.</p>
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
              <h2 className="font-display text-sm font-semibold text-ink">Kepatuhan SLA Persetujuan Cabang</h2>
              <div className="mt-3 divide-y divide-line text-xs">
                {summary.sla_compliance_matrix.map((row) => (
                  <div key={row.branch_id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-medium text-ink">{row.branch_name}</p>
                      <p className="font-mono text-[10.5px] text-muted">
                        {row.total_items} item · {row.overdue_items} overdue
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
      ) : summary.view_mode === "BRANCH_MANAGER" ? (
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
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summary.tasks.map((task) => (
            <Link
              key={task.title}
              href={task.href}
              className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
            >
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{task.module}</p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-ink">{task.count}</p>
              <p className="mt-1 text-xs text-muted">{task.title}</p>
            </Link>
          ))}
        </section>
      )}

      {/* Quick Navigation Cards (Sprint 2A + 2B Live Modules) */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">Akses Cepat Modul Governance &amp; Approvals</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Link
            href="/approvals"
            className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
          >
            <Inbox className="size-5 text-accent" aria-hidden />
            <h3 className="mt-3 font-display text-sm font-semibold text-ink">Approval Inbox</h3>
            <p className="mt-1 text-xs text-muted">
              Antrean persetujuan Primary DB, Bulk Approve 5 kriteria, eskalasi SoD, &amp; timeline audit.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
              Buka inbox <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>

          {user.is_tenant_admin ? (
            <>
              <Link
                href="/workspace/controls"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <SlidersHorizontal className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Controls &amp; SoD</h3>
                <p className="mt-1 text-xs text-muted">
                  Batas Manajer, Hard Cap, penurunan profil CV, &amp; rotasi Auditor Email 72 jam.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Kelola kontrol <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>

              <Link
                href="/workspace/activity-log"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <FileSearch className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Activity Log</h3>
                <p className="mt-1 text-xs text-muted">
                  Jejak audit append-only keyset pagination &amp; ekspor CSV streaming.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Lihat log <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>

              <Link
                href="/workspace/members"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <Users className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Members &amp; Deputies</h3>
                <p className="mt-1 text-xs text-muted">
                  Registrasi staf 5 langkah, mutasi cabang, &amp; delegasi Deputy Approver.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Kelola tim <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>

              <Link
                href="/workspace/units"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <Building2 className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Units &amp; Branches</h3>
                <p className="mt-1 text-xs text-muted">
                  Unit bisnis, cabang, timezone WIB/WITA/WIT, dan validasi kuota paket.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Buka modul <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>

              <Link
                href="/workspace/roles"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <KeyRound className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Roles &amp; Permissions</h3>
                <p className="mt-1 text-xs text-muted">
                  Peran bawaan imutabel, 9 Task Markers SoD, dan duplikasi peran kustom.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Buka modul <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </>
          ) : null}

          <Link
            href="/profile/security"
            className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
          >
            <ShieldCheck className="size-5 text-positive" aria-hidden />
            <h3 className="mt-3 font-display text-sm font-semibold text-ink">Profile &gt; Security</h3>
            <p className="mt-1 text-xs text-muted">
              Ubah kata sandi, rotasi PIN POS 6-digit, reset PIN Online TA (cooling 24j), &amp; 2FA.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-positive">
              Kelola keamanan <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
