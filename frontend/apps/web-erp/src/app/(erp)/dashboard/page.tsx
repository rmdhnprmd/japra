"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { purgeOnboardingSampleData } from "@/lib/onboarding/onboardingClient";
import { extractApiErrorMessage, isStructuredBlockPayload } from "@/lib/workspace/workspaceClient";

export default function DashboardPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  if (!context) return null;

  const { user, tenant, organization, deputy } = context;
  const quotas = tenant?.quotas;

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
            {user.is_tenant_admin ? "Executive Workspace Overview" : "Branch Workspace Overview"}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
            Selamat datang, {user.full_name}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {tenant?.legal_name} · {tenant?.entity_type} · Profil SoD {tenant?.sod_profile} · Koneksi DB:{" "}
            <span className="font-mono text-ink">{context.connection}</span>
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

      {/* Core Workspace Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Unit &amp; Cabang Aktif</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {quotas?.active_business_units ?? organization.business_units.length} Unit ·{" "}
            {quotas?.active_branches ?? 0} Cabang
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Kuota {tenant?.subscription_tier}: {quotas?.max_business_units ?? "∞"} unit /{" "}
            {quotas?.max_branches ?? "∞"} cabang
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Tata Kelola SoD</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">{tenant?.sod_profile}</p>
          <p className="mt-1 text-[11.5px] text-muted">
            Auditor Email:{" "}
            <span className="font-mono text-ink">
              {tenant?.auditor_email ? `${tenant.auditor_email} (${tenant.auditor_email_status})` : "Belum terdaftar"}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Keamanan Akun</p>
          <p className="mt-2 flex items-center gap-2 font-display text-2xl font-semibold text-ink">
            {user.is_mfa_enabled ? (
              <>
                <ShieldCheck className="size-5 text-positive" aria-hidden />
                <span>2FA Aktif</span>
              </>
            ) : (
              <>
                <Shield className="size-5 text-warning" aria-hidden />
                <span>2FA Belum Aktif</span>
              </>
            )}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Online PIN: {user.has_online_pin ? "Terpasang" : "Belum"} · Context v{user.context_version}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Status Delegasi &amp; DDNS</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {deputy ? "Deputy Aktif" : `${user.roles.length} Peran`}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Branch Transfer: {organization.ddns.can_branch_transfer ? "Aktif" : "Tersembunyi (<2 cabang)"}
          </p>
        </div>
      </div>

      {/* Sprint 2A Live Governance Quick Links */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">Tata Kelola Workspace (Sprint 2A Aktif)</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {user.is_tenant_admin ? (
            <>
              <Link
                href="/workspace/units"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <Building2 className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Units &amp; Branches</h3>
                <p className="mt-1 text-xs text-muted">
                  Kelola unit bisnis, cabang, timezone WIB/WITA/WIT, dan validasi kuota paket.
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
                  8 peran bawaan imutabel, 9 Task Markers SoD, dan duplikasi peran kustom.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  Buka modul <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>

              <Link
                href="/workspace/members"
                className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
              >
                <Users className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-display text-sm font-semibold text-ink">Members &amp; Deputies</h3>
                <p className="mt-1 text-xs text-muted">
                  Registrasi staf 5 langkah, deteksi bentrokan SoD, mutasi cabang, &amp; Deputy Approver.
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
              Ubah kata sandi, rotasi PIN POS 6-digit, reset PIN Online TA (cooling 24j), &amp; aktifkan 2FA.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-positive">
              Kelola keamanan <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </div>
      </section>

      {/* Sprint 2B Upcoming Modules */}
      <section id="approvals" className="rounded-2xl border border-dashed border-line-strong bg-surface/50 p-5">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-5 text-accent" aria-hidden />
          <div>
            <h2 className="font-display text-sm font-semibold text-ink">
              Siap Lanjut ke Sprint 2B: Dashboard KPI Penuh, Approval Inbox, Controls &amp; SoD, &amp; Activity Log
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Kerangka App Shell DDNS, `WorkspaceContext`, izin 9 Task Markers, dan guard RLS/SoD sudah aktif penuh.
              Widget analitik lintas cabang (`GET /api/dashboard/summary`), antrean persetujuan berjenjang (`Approvals`),
              pengaturan `Controls &amp; SoD`, serta streaming `Activity Log` dijadwalkan tepat di tahap berikutnya (Sprint 2B).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

