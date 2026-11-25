"use client";

import type {
  ControlsApprovalRuleDto,
  ControlsOverviewDto,
  StructuredBlockPayload,
} from "@japra/api-contract";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  cancelAuditorEmailRotation,
  extractApiErrorMessage,
  fetchControlsOverview,
  isStructuredBlockPayload,
  registerOrRotateAuditorEmail,
  toggleSingleOwnerOverride,
  updateApprovalRule,
  updateSodProfile,
  verifyAuditorEmailCode,
} from "@/lib/workspace/workspaceClient";

function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

interface RuleDraft {
  managerLimit: string;
  hardCap: string;
  branchSla: string;
  taSla: string;
  onlinePin: string;
}

export default function ControlsAndSodPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const [data, setData] = useState<ControlsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);
  const [isPending, startTransition] = useTransition();

  // Rule drafts keyed by rule id
  const [ruleDrafts, setRuleDrafts] = useState<Record<string, RuleDraft>>({});

  // Auditor Email form state
  const [auditorInput, setAuditorInput] = useState("");
  const [auditorPin, setAuditorPin] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  // CV SoD downgrade form state
  const [downgradePin, setDowngradePin] = useState("");
  const [downgradeReason, setDowngradeReason] = useState("");

  const syncDraftsFromRules = useCallback((rules: ControlsApprovalRuleDto[]) => {
    const next: Record<string, RuleDraft> = {};
    for (const rule of rules) {
      next[rule.id] = {
        managerLimit: String(Math.round(rule.manager_limit)),
        hardCap: String(Math.round(rule.hard_cap)),
        branchSla: String(rule.branch_sla_business_days),
        taSla: String(rule.ta_sla_business_days),
        onlinePin: "",
      };
    }
    setRuleDrafts(next);
  }, []);

  const reload = useCallback(async () => {
    const res = await fetchControlsOverview();
    if (res.ok) {
      setData(res.data);
      syncDraftsFromRules(res.data.approval_rules);
    } else if (isStructuredBlockPayload(res.data)) {
      setBlockPayload(res.data);
    } else {
      setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat konfigurasi Controls & SoD."));
    }
    setLoading(false);
  }, [syncDraftsFromRules]);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetchControlsOverview();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        syncDraftsFromRules(res.data.approval_rules);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat konfigurasi Controls & SoD."));
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [syncDraftsFromRules]);

  function clearAlerts() {
    setNotice(null);
    setErrorMsg(null);
    setBlockPayload(null);
  }

  function handleRuleSave(rule: ControlsApprovalRuleDto) {
    const draft = ruleDrafts[rule.id];
    if (!draft) return;
    clearAlerts();
    startTransition(async () => {
      const res = await updateApprovalRule(rule.id, {
        manager_limit: Number(draft.managerLimit || 0),
        hard_cap: Number(draft.hardCap || 0),
        branch_sla_business_days: Number(draft.branchSla || 1),
        ta_sla_business_days: Number(draft.taSla || 1),
        online_pin: draft.onlinePin.trim() || undefined,
      });

      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal memperbarui aturan persetujuan."));
        }
        return;
      }

      const escalated = Number(res.data.in_flight_escalated_count ?? 0);
      const direction = String(res.data.direction ?? "UPDATED");
      setNotice(
        direction === "TIGHTENED" && escalated > 0
          ? `Batas ${rule.transaction_type} diperketat. ${escalated} item pending di atas batas baru otomatis dieskalasi ke Tenant Admin.`
          : `Aturan persetujuan ${rule.transaction_type} berhasil diperbarui (${direction}).`,
      );
      await reload();
    });
  }

  function handleAuditorSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearAlerts();
    setDevCodeHint(null);
    startTransition(async () => {
      const res = await registerOrRotateAuditorEmail({
        auditor_email: auditorInput.trim(),
        online_pin: auditorPin.trim() || undefined,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal menyimpan Auditor Email."));
        }
        return;
      }
      if (typeof res.data.dev_verification_code === "string") {
        setDevCodeHint(res.data.dev_verification_code);
      }
      setNotice(String(res.data.message ?? "Auditor Email diperbarui."));
      setAuditorPin("");
      await Promise.all([reload(), refreshContext()]);
    });
  }

  function handleAuditorVerify(e: React.FormEvent) {
    e.preventDefault();
    clearAlerts();
    startTransition(async () => {
      const res = await verifyAuditorEmailCode(verifyCode.trim());
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Kode verifikasi tidak valid."));
        }
        return;
      }
      setNotice("Auditor Email berhasil diverifikasi dan kini aktif sebagai pengawas independen.");
      setVerifyCode("");
      setDevCodeHint(null);
      await Promise.all([reload(), refreshContext()]);
    });
  }

  function handleCancelRotation() {
    clearAlerts();
    startTransition(async () => {
      const res = await cancelAuditorEmailRotation();
      if (!res.ok) {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal membatalkan rotasi Auditor Email."));
        return;
      }
      setNotice("Rotasi Auditor Email 72 jam dibatalkan. Alamat pengawas lama tetap aktif.");
      await Promise.all([reload(), refreshContext()]);
    });
  }

  function handleSodProfileChange(target: "STRICT" | "LIGHT") {
    clearAlerts();
    startTransition(async () => {
      const res = await updateSodProfile({
        target_profile: target,
        online_pin: target === "LIGHT" ? downgradePin.trim() : undefined,
        reason: target === "LIGHT" ? downgradeReason.trim() : undefined,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal mengubah profil SoD."));
        }
        return;
      }
      setNotice(`Profil SoD berhasil diubah ke ${target} dan dicatat permanen di Activity Log.`);
      setDowngradePin("");
      setDowngradeReason("");
      await Promise.all([reload(), refreshContext()]);
    });
  }

  function handleToggleSingleOwnerOverride(enabled: boolean) {
    clearAlerts();
    startTransition(async () => {
      const res = await toggleSingleOwnerOverride(enabled);
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal mengubah pengaturan Single-Owner Override."));
        }
        return;
      }
      setNotice(
        enabled
          ? "Single-Owner Override diaktifkan (wajib PIN Online TA & alasan tertulis di setiap persetujuan mandiri)."
          : "Single-Owner Override dinonaktifkan.",
      );
      await reload();
    });
  }

  if (!context?.user.is_tenant_admin) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
        Menu Controls &amp; SoD eksklusif untuk Tenant Admin / Co-Admin.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
            Workspace Governance · Controls &amp; SoD
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
            Pengendalian Internal &amp; Aturan Persetujuan
          </h1>
          <p className="mt-1 text-xs text-muted">
            Kelola Batas Manajer, Hard Cap, profil SoD ({data?.tenant.entity_type ?? "—"}), Single-Owner Override, dan
            verifikasi Auditor Email independen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => reload()}
          disabled={loading || isPending}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          <span>Muat Ulang</span>
        </button>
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

      {errorMsg ? (
        <div className="flex items-center gap-2 rounded-xl border border-danger/35 bg-tint-rose px-4 py-3 text-xs text-[var(--tint-ink-rose)]">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {loading || !data ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-xs text-muted">
          Memuat status pengendalian internal...
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Profil SoD</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{data.tenant.sod_profile}</p>
              <p className="mt-1 text-[11px] text-muted">Entitas {data.tenant.entity_type}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Konflik Multi-Peran</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                {data.summary.active_role_conflicts}
              </p>
              <p className="mt-1 text-[11px] text-muted">Deteksi otomatis 9 Task Markers</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Eskalasi Pending</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                {data.summary.pending_escalations}
              </p>
              <p className="mt-1 text-[11px] text-muted">Overdue SLA: {data.summary.overdue_approvals}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Override (7 Hari)</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                {data.summary.single_owner_overrides_7d}
              </p>
              <p className="mt-1 text-[11px] text-muted">Log SINGLE_OWNER_OVERRIDE</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Anomali Audit (7 Hari)</p>
              <p className="mt-1.5 font-display text-xl font-semibold text-ink">{data.summary.anomaly_events_7d}</p>
              <p className="mt-1 text-[11px] text-muted">PIN dicabut &amp; selisih offline</p>
            </div>
          </div>

          {/* Auditor Email & SoD Profile Controls */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Secondary Oversight / Auditor Email */}
            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                    <MailCheck className="size-4 text-accent" aria-hidden />
                    <span>Secondary Oversight / Auditor Email</span>
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Wajib berbeda dari email Tenant Admin. Menerima alert prioritas tinggi atas pelonggaran batas,
                    override, dan pembukaan periode. Rotasi alamat terverifikasi dilindungi tunda keamanan 72 jam.
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold ${
                    data.tenant.auditor_email_status === "VERIFIED"
                      ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                      : data.tenant.auditor_email_status === "ROTATION_PENDING"
                        ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                        : "bg-surface-2 text-muted"
                  }`}
                >
                  {data.tenant.auditor_email_status}
                </span>
              </div>

              <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
                <p className="text-muted">
                  Email Aktif:{" "}
                  <span className="font-mono font-semibold text-ink">
                    {data.tenant.auditor_email ?? "Belum terdaftar"}
                  </span>
                </p>
                {data.tenant.auditor_pending_email ? (
                  <div className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px]">
                    <p className="flex items-center gap-1.5 font-semibold text-[var(--tint-ink-peach)]">
                      <Clock className="size-3.5" aria-hidden />
                      <span>Rotasi 72 Jam Menuju: {data.tenant.auditor_pending_email}</span>
                    </p>
                    <p className="text-muted">
                      Efektif otomatis:{" "}
                      {data.tenant.auditor_rotation_effective_at
                        ? new Date(data.tenant.auditor_rotation_effective_at).toLocaleString("id-ID")
                        : "—"}
                    </p>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleCancelRotation}
                      className="mt-1 inline-flex min-h-8 items-center rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-surface-3"
                    >
                      Batalkan Rotasi
                    </button>
                  </div>
                ) : null}
              </div>

              <form onSubmit={handleAuditorSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-ink">
                    {data.tenant.auditor_email_status === "VERIFIED"
                      ? "Ganti / Rotasi Alamat Auditor Email (Tunda 72 Jam)"
                      : "Alamat Auditor Email Independen"}
                  </label>
                  <input
                    type="email"
                    required
                    value={auditorInput}
                    onChange={(e) => setAuditorInput(e.target.value)}
                    placeholder="auditor@kap-eksternal.co.id"
                    className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
                  />
                </div>

                {data.tenant.auditor_email_status === "VERIFIED" ||
                data.tenant.auditor_email_status === "ROTATION_PENDING" ? (
                  <div>
                    <label className="block text-[11.5px] font-medium text-ink">
                      PIN Online Tenant Admin (6-8 digit, wajib untuk rotasi)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={auditorPin}
                      onChange={(e) => setAuditorPin(e.target.value)}
                      placeholder="••••••"
                      className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
                    />
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  {data.tenant.auditor_email_status === "VERIFIED"
                    ? "Ajukan Rotasi (72 Jam)"
                    : "Daftarkan & Kirim Kode Verifikasi"}
                </button>
              </form>

              {data.tenant.auditor_email_status === "PENDING_VERIFICATION" ||
              data.tenant.auditor_email_status === "ROTATION_PENDING" ? (
                <form onSubmit={handleAuditorVerify} className="space-y-2 border-t border-line pt-3">
                  <label className="block text-[11.5px] font-medium text-ink">
                    Verifikasi Kode 6 Digit{" "}
                    {devCodeHint ? (
                      <span className="font-mono text-accent">(Dev code: {devCodeHint})</span>
                    ) : null}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="123456"
                      className="w-36 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
                    />
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex min-h-9 items-center rounded-lg border border-positive/40 bg-tint-mint px-3 text-xs font-semibold text-[var(--tint-ink-mint)] hover:opacity-90"
                    >
                      Verifikasi Sekarang
                    </button>
                  </div>
                </form>
              ) : null}
            </section>

            {/* SoD Profile & Single-Owner Override */}
            <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                  <ShieldCheck className="size-4 text-accent" aria-hidden />
                  <span>Profil SoD &amp; Single-Owner Override</span>
                </h2>
                <p className="mt-1 text-xs text-muted">
                  PT terkunci permanen pada profil <strong>STRICT</strong>. CV dapat menurunkan ke{" "}
                  <strong>LIGHT</strong> dengan 2FA + PIN Online + Auditor Email terverifikasi + alasan tertulis.
                </p>
              </div>

              {data.tenant.entity_type === "PT" ? (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
                  <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                  <span>
                    Badan hukum <strong>PT</strong> terkunci permanen pada profil <strong>STRICT</strong> sesuai
                    kebijakan tata kelola anti-fraud JapraERP.
                  </span>
                </div>
              ) : null}

              {data.capabilities.can_upgrade_sod_profile ? (
                <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
                  <p className="font-semibold text-ink">Tingkatkan ke Profil STRICT</p>
                  <p className="mt-1 text-muted">
                    Memblokir perangkapan Manajer+Kasir dan menonaktifkan Single-Owner Override secara instan.
                  </p>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleSodProfileChange("STRICT")}
                    className="mt-2.5 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Aktifkan Profil STRICT
                  </button>
                </div>
              ) : null}

              {data.capabilities.can_downgrade_sod_profile ? (
                <div className="space-y-2.5 rounded-xl border border-warning/35 bg-tint-peach/40 p-3.5 text-xs">
                  <p className="font-semibold text-ink">Penurunan Profil CV: STRICT → LIGHT</p>
                  <p className="text-[11.5px] text-muted">
                    Wajib 2FA aktif, di luar masa tenang PIN 24 jam, Auditor Email terverifikasi, PIN Online TA, dan
                    alasan tertulis permanen (minimal 15 karakter).
                  </p>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={downgradePin}
                    onChange={(e) => setDowngradePin(e.target.value)}
                    placeholder="PIN Online TA (6-8 digit)"
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
                  />
                  <textarea
                    rows={2}
                    value={downgradeReason}
                    onChange={(e) => setDowngradeReason(e.target.value)}
                    placeholder="Tuliskan alasan operasional penurunan profil SoD CV (min. 15 karakter)..."
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleSodProfileChange("LIGHT")}
                    className="inline-flex min-h-9 items-center rounded-lg border border-warning/40 bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
                  >
                    Turunkan ke Profil LIGHT
                  </button>
                </div>
              ) : null}

              {data.tenant.sod_profile === "LIGHT" ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-ink">Single-Owner Override (Profil LIGHT)</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Izinkan pemilik menyetujui transaksi buatannya sendiri hingga Hard Cap dengan PIN TA &amp; alert
                      Auditor Email.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleSingleOwnerOverride(!data.tenant.single_owner_override_enabled)}
                    className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition ${
                      data.tenant.single_owner_override_enabled
                        ? "border border-positive/40 bg-tint-mint text-[var(--tint-ink-mint)]"
                        : "border border-line bg-surface text-ink hover:bg-surface-3"
                    }`}
                  >
                    {data.tenant.single_owner_override_enabled ? "Aktif (Matikan)" : "Aktifkan"}
                  </button>
                </div>
              ) : null}
            </section>
          </div>

          {/* Approval Rules Table */}
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                  <SlidersHorizontal className="size-4 text-accent" aria-hidden />
                  <span>Approval Rules (Batas Manajer, Hard Cap &amp; SLA Hari Kerja)</span>
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Memperketat batas langsung aktif tanpa PIN dan otomatis mengeskalasi dokumen pending yang melampaui
                  batas baru. Melonggarkan batas wajib 2FA + Auditor Email terverifikasi + PIN Online TA.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-3">Jenis Transaksi</th>
                    <th className="px-3 py-2.5">Batas Manajer (IDR)</th>
                    <th className="px-3 py-2.5">Hard Cap (IDR)</th>
                    <th className="px-3 py-2.5">SLA Cabang (HK)</th>
                    <th className="px-3 py-2.5">SLA TA (HK)</th>
                    <th className="px-3 py-2.5">PIN Online (jika longgar)</th>
                    <th className="py-2.5 pl-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.approval_rules.map((rule) => {
                    const draft = ruleDrafts[rule.id] ?? {
                      managerLimit: String(Math.round(rule.manager_limit)),
                      hardCap: String(Math.round(rule.hard_cap)),
                      branchSla: String(rule.branch_sla_business_days),
                      taSla: String(rule.ta_sla_business_days),
                      onlinePin: "",
                    };
                    return (
                      <tr key={rule.id} className="align-middle">
                        <td className="py-3 pr-3">
                          <p className="font-mono text-xs font-semibold text-ink">{rule.transaction_type}</p>
                          <p className="text-[11px] text-muted">
                            Saat ini: {formatIdr(rule.manager_limit)} / {formatIdr(rule.hard_cap)}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min={0}
                            step={500000}
                            value={draft.managerLimit}
                            onChange={(e) =>
                              setRuleDrafts((prev) => ({
                                ...prev,
                                [rule.id]: { ...draft, managerLimit: e.target.value },
                              }))
                            }
                            className="w-36 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min={0}
                            step={1000000}
                            value={draft.hardCap}
                            onChange={(e) =>
                              setRuleDrafts((prev) => ({
                                ...prev,
                                [rule.id]: { ...draft, hardCap: e.target.value },
                              }))
                            }
                            className="w-36 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min={1}
                            max={14}
                            value={draft.branchSla}
                            onChange={(e) =>
                              setRuleDrafts((prev) => ({
                                ...prev,
                                [rule.id]: { ...draft, branchSla: e.target.value },
                              }))
                            }
                            className="w-16 rounded-lg border border-line bg-surface-2 px-2 py-1.5 font-mono text-xs text-ink"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min={1}
                            max={14}
                            value={draft.taSla}
                            onChange={(e) =>
                              setRuleDrafts((prev) => ({
                                ...prev,
                                [rule.id]: { ...draft, taSla: e.target.value },
                              }))
                            }
                            className="w-16 rounded-lg border border-line bg-surface-2 px-2 py-1.5 font-mono text-xs text-ink"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="password"
                            inputMode="numeric"
                            placeholder="PIN jika naik"
                            value={draft.onlinePin}
                            onChange={(e) =>
                              setRuleDrafts((prev) => ({
                                ...prev,
                                [rule.id]: { ...draft, onlinePin: e.target.value },
                              }))
                            }
                            className="w-28 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-ink"
                          />
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRuleSave(rule)}
                            className="inline-flex min-h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            Simpan
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Active Multi-Role SoD Conflicts */}
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <ShieldAlert className="size-4 text-warning" aria-hidden />
              <span>Peringatan Kombinasi Multi-Peran Aktif</span>
            </h2>
            {data.role_conflicts.length === 0 ? (
              <p className="text-xs text-muted">
                Tidak ada kombinasi multi-peran berisiko terdeteksi pada anggota aktif saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.role_conflicts.map((conflict) => (
                  <div
                    key={conflict.user_id}
                    className="rounded-xl border border-warning/35 bg-tint-peach/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-ink">
                        {conflict.full_name}{" "}
                        <span className="font-normal text-muted">({conflict.branch_name ?? "Tenant Scope"})</span>
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {conflict.roles.map((r) => (
                          <span
                            key={r}
                            className="rounded bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] text-muted">
                      {[...conflict.hard_blocks, ...conflict.warnings].map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

