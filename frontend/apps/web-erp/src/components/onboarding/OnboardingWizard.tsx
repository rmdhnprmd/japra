"use client";

import type {
  BusinessUnitType,
  EntityType,
  ManagerLimitPreset,
  OnboardingStateDto,
  SodProfile,
} from "@japra/api-contract";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Rocket,
  Shield,
  Trash2,
} from "lucide-react";
import { exchangeHandoffTicket } from "@/lib/auth/apiAuthClient";
import {
  fetchOnboardingState,
  launchWorkspace,
  purgeOnboardingSampleData,
  saveOnboardingStep1,
  saveOnboardingStep2,
  saveOnboardingStep3,
  saveOnboardingStep4,
  saveOnboardingStep5,
  saveOnboardingStep6,
} from "@/lib/onboarding/onboardingClient";

function HandoffExchangeEffect({ onExchanged }: { onExchanged: () => void }) {
  const searchParams = useSearchParams();
  const handoffCode = searchParams.get("handoff_code");

  useEffect(() => {
    if (!handoffCode) return;
    let active = true;

    void (async () => {
      await exchangeHandoffTicket(handoffCode, "onboarding_handoff");
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", window.location.pathname);
      }
      if (active) {
        onExchanged();
      }
    })();

    return () => {
      active = false;
    };
  }, [handoffCode, onExchanged]);

  return null;
}

const STEP_LABELS: Record<number, string> = {
  1: "Legalitas, Profil SoD & PIN",
  2: "Unit Bisnis & Jenis Usaha",
  3: "Cabang Pertama & Timezone",
  4: "Modul & Peran Aktif",
  5: "Batas Manajer & SLA",
  6: "Undang Tim Cabang",
  7: "Ringkasan & Peluncuran",
};

export function OnboardingWizard({ initialStep }: { initialStep?: number }) {
  const [step, setStep] = useState<number>(initialStep && initialStep >= 1 && initialStep <= 7 ? initialStep : 1);
  const [state, setState] = useState<OnboardingStateDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [launched, setLaunched] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Step 1 form state
  const [entityType, setEntityType] = useState<EntityType>("UMKM");
  const [sodProfile, setSodProfile] = useState<SodProfile>("LIGHT");
  const [isSingleApprover, setIsSingleApprover] = useState(true);
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [slug, setSlug] = useState("");
  const [defaultTimezone, setDefaultTimezone] = useState("Asia/Jakarta");
  const [onlinePin, setOnlinePin] = useState("");
  const [auditorEmail, setAuditorEmail] = useState("");
  const [npwp, setNpwp] = useState("");

  // Step 2 form state
  const [unitName, setUnitName] = useState("Unit Bisnis Utama");
  const [unitType, setUnitType] = useState<BusinessUnitType>("RETAIL");

  // Step 3 form state
  const [branchName, setBranchName] = useState("Cabang Utama - Jakarta");
  const [branchCode, setBranchCode] = useState("BR-001");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [branchTimezone, setBranchTimezone] = useState("Asia/Jakarta");
  const [loadSampleData, setLoadSampleData] = useState(true);

  // Step 4 form state
  const [enabledAddons, setEnabledAddons] = useState<string[]>(["POS", "CRM", "SALES_CHANNELS"]);
  const [activeRoles, setActiveRoles] = useState<string[]>([
    "BRANCH_MANAGER",
    "ACCOUNTANT",
    "PURCHASING",
    "WAREHOUSE_STAFF",
    "HR_PAYROLL",
    "CASHIER",
  ]);

  // Step 5 form state
  const [limitPreset, setLimitPreset] = useState<ManagerLimitPreset>("MODERATE");
  const [branchSla, setBranchSla] = useState(1);
  const [taSla, setTaSla] = useState(1);

  // Step 6 form state
  const [inviteName, setInviteName] = useState("");
  const [inviteAuthMode, setInviteAuthMode] = useState<"email" | "staff_id">("staff_id");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteStaffId, setInviteStaffId] = useState("KASIR-01");
  const [inviteRole, setInviteRole] = useState("CASHIER");
  const [invitePosPin, setInvitePosPin] = useState("123456");

  const hydrateFromServer = useCallback(async () => {
    const res = await fetchOnboardingState();
    if (!res.ok) {
      return;
    }

    const dto = res.data;
    setState(dto);
    if (!initialStep && dto.onboarding_step) {
      setStep(dto.onboarding_step);
    }

    setEntityType(dto.tenant.entity_type);
    setSodProfile(dto.tenant.sod_profile);
    setIsSingleApprover(dto.is_single_approver_mode);
    setLegalName(dto.tenant.legal_name);
    setDisplayName(dto.tenant.display_name);
    setSlug(dto.tenant.slug);
    setDefaultTimezone(dto.tenant.default_timezone);
    setAuditorEmail(dto.tenant.auditor_email ?? "");

    if (dto.business_unit) {
      setUnitName(dto.business_unit.name);
      setUnitType(dto.business_unit.unit_type);
      setEnabledAddons(dto.business_unit.catalog.default_addons);
      setActiveRoles(dto.business_unit.catalog.default_roles);
    }

    if (dto.branch) {
      setBranchName(dto.branch.name);
      setBranchCode(dto.branch.code);
      setBranchAddress(dto.branch.address ?? "");
      setBranchPhone(dto.branch.phone_number ?? "");
      setBranchTimezone(dto.branch.timezone);
      if (dto.branch.active_roles.length > 0) {
        setActiveRoles(dto.branch.active_roles);
      }
    }
  }, [initialStep]);

  useEffect(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  const totalSteps = isSingleApprover && entityType === "UMKM" && sodProfile === "LIGHT" ? 6 : 7;
  const displayStepNumber = totalSteps === 6 && step > 5 ? step - 1 : step;

  function handleEntityChange(nextEntity: EntityType) {
    setEntityType(nextEntity);
    if (nextEntity === "PT") {
      setSodProfile("STRICT");
      setIsSingleApprover(false);
    } else if (nextEntity === "CV") {
      setSodProfile("STRICT");
      setIsSingleApprover(false);
    } else {
      setSodProfile("LIGHT");
      setIsSingleApprover(true);
    }
  }

  function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const res = await saveOnboardingStep1({
        entity_type: entityType,
        sod_profile: entityType === "PT" ? "STRICT" : sodProfile,
        is_single_approver_mode: entityType === "UMKM" && sodProfile === "LIGHT" ? isSingleApprover : false,
        legal_name: legalName,
        display_name: displayName,
        slug,
        default_timezone: defaultTimezone,
        online_pin: onlinePin,
        auditor_email: auditorEmail.trim() || undefined,
        npwp: npwp.trim() || undefined,
      });

      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? res.data.user_message ?? "Failed to save Step 1."));
        return;
      }

      await hydrateFromServer();
      setStep(2);
    });
  }

  function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    startTransition(async () => {
      const res = await saveOnboardingStep2({ name: unitName, unit_type: unitType });
      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? "Failed to save Step 2."));
        return;
      }
      await hydrateFromServer();
      setStep(3);
    });
  }

  function handleStep3Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    startTransition(async () => {
      const res = await saveOnboardingStep3({
        name: branchName,
        code: branchCode,
        address: branchAddress.trim() || undefined,
        phone_number: branchPhone.trim() || undefined,
        timezone: branchTimezone,
        load_sample_data: loadSampleData,
      });
      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? "Failed to save Step 3."));
        return;
      }
      await hydrateFromServer();
      setStep(4);
    });
  }

  function handleStep4Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    startTransition(async () => {
      const res = await saveOnboardingStep4({
        enabled_addons: enabledAddons,
        active_roles: activeRoles,
      });
      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? "Failed to save Step 4."));
        return;
      }
      await hydrateFromServer();
      setStep(Number(res.data.next_step ?? 5));
    });
  }

  function handleStep5Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    startTransition(async () => {
      const res = await saveOnboardingStep5({
        preset: limitPreset,
        branch_sla_business_days: branchSla,
        ta_sla_business_days: taSla,
      });
      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? "Failed to save Step 5."));
        return;
      }
      await hydrateFromServer();
      setStep(6);
    });
  }

  function handleStep6Submit(skip: boolean) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await saveOnboardingStep6(
        skip
          ? { skip: true }
          : {
              skip: false,
              invites: inviteName.trim()
                ? [
                    {
                      full_name: inviteName.trim(),
                      auth_mode: inviteAuthMode,
                      email: inviteAuthMode === "email" ? inviteEmail.trim() : undefined,
                      staff_id: inviteAuthMode === "staff_id" ? inviteStaffId.trim() : undefined,
                      pos_pin: inviteAuthMode === "staff_id" ? invitePosPin.trim() : undefined,
                      roles: [inviteRole],
                    },
                  ]
                : [],
            },
      );

      if (!res.ok) {
        setErrorMessage(String(res.data.user_message ?? res.data.message ?? "Failed to save Step 6."));
        return;
      }

      await hydrateFromServer();
      setStep(7);
    });
  }

  function handleLaunch() {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await launchWorkspace();
      if (!res.ok) {
        setErrorMessage(String(res.data.message ?? "Failed to launch workspace."));
        return;
      }
      setLaunched(true);
      await hydrateFromServer();
    });
  }

  function handlePurgeSampleData() {
    setErrorMessage(null);
    setStatusMessage(null);
    startTransition(async () => {
      const res = await purgeOnboardingSampleData();
      if (!res.ok) {
        setErrorMessage("Failed to purge sample data. Only Trial workspaces can purge sample data.");
        return;
      }
      setStatusMessage(
        `Sample data cleared cleanly (${res.data.total_deleted_rows} sample rows purged via app_compliance_worker).`,
      );
      await hydrateFromServer();
    });
  }

  return (
    <main className="min-h-dvh bg-bg px-4 py-10">
      <Suspense fallback={null}>
        <HandoffExchangeEffect onExchanged={() => void hydrateFromServer()} />
      </Suspense>

      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Step {displayStepNumber} of {totalSteps} · {totalSteps === 6 ? "Light 1-Approver" : "Standard Governance"}
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
              {STEP_LABELS[step] ?? "Onboarding Workspace"}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {state?.tenant.has_sample_data ? (
              <button
                type="button"
                disabled={isPending}
                onClick={handlePurgeSampleData}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>Clear Sample Data</span>
              </button>
            ) : null}
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-3 text-xs font-medium text-muted hover:text-ink"
            >
              Sign In
            </Link>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${Math.round((displayStepNumber / totalSteps) * 100)}%` }}
            />
          </div>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {statusMessage ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        <section className="rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-glass)]">
          {launched ? (
            <div className="space-y-4 py-6 text-center">
              <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
              <h2 className="font-display text-2xl font-semibold text-ink">
                JapraERP Workspace Launched
              </h2>
              <p className="mx-auto max-w-md text-sm text-muted">
                Onboarding selesai (`onboarding_completed_at` tercatat). Workspace Anda siap digunakan di portal ERP.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <Link
                  href="/dashboard"
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>Go to Workspace</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          ) : step === 1 ? (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {(["UMKM", "CV", "PT"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleEntityChange(type)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      entityType === type
                        ? "border-accent bg-accent/10"
                        : "border-line bg-bg/60 hover:border-line-strong"
                    }`}
                  >
                    <p className="font-display text-sm font-semibold text-ink">{type}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {type === "PT"
                        ? "Terkunci STRICT SoD"
                        : type === "CV"
                          ? "Default STRICT SoD"
                          : "Default LIGHT SoD"}
                    </p>
                  </button>
                ))}
              </div>

              {entityType === "UMKM" ? (
                <label className="flex items-start gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
                  <input
                    type="checkbox"
                    checked={isSingleApprover}
                    onChange={(e) => setIsSingleApprover(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block text-ink">
                      Saya mengelola transaksi cabang sendiri (1-Approver Fast Setup)
                    </strong>
                    <span className="text-muted">
                      Melewati Step 5 otomatis dengan Batas Manajer Rp 10.000.000 & Hard Cap Rp 50.000.000.
                    </span>
                  </span>
                </label>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Legal Company Name</label>
                  <input
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="PT Kopi Nusantara Sejahtera"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Brand / Display Name</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Kopi Nusantara"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Workspace URL Slug</label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="kopi-nusantara"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Default Timezone</label>
                  <select
                    value={defaultTimezone}
                    onChange={(e) => setDefaultTimezone(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  >
                    <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                    <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                    <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Tenant Admin Online PIN (min. 6 digits)
                  </label>
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    pattern="\d{6,8}"
                    value={onlinePin}
                    onChange={(e) => setOnlinePin(e.target.value)}
                    placeholder="6 digit numerik"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Auditor Email (Opsional saat Trial)
                  </label>
                  <input
                    type="email"
                    value={auditorEmail}
                    onChange={(e) => setAuditorEmail(e.target.value)}
                    placeholder="auditor@eksternal.co.id"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">NPWP (Opsional, dienkripsi di Tax Vault)</label>
                <input
                  value={npwp}
                  onChange={(e) => setNpwp(e.target.value)}
                  placeholder="01.234.567.8-901.000"
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>{isPending ? "Saving..." : "Continue"}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          ) : step === 2 ? (
            <form onSubmit={handleStep2Submit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Nama Unit Bisnis</label>
                <input
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["RETAIL", "Dagang / Retail", "Ritel, grosir, minimarket, F&B, distribusi fisik"],
                    ["SERVICES", "Jasa", "Klinik, bengkel servis, perawatan, layanan profesional"],
                    ["MANUFACTURING", "Manufaktur", "Pabrikasi, perakitan, BOM & Work Orders"],
                    ["AGENCY", "Agensi / Proyek", "Konsultan, agensi kreatif, kontraktor & timesheets"],
                  ] as const
                ).map(([code, title, desc]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setUnitType(code)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      unitType === code ? "border-accent bg-accent/10" : "border-line bg-bg/60"
                    }`}
                  >
                    <p className="font-display text-sm font-semibold text-ink">{title}</p>
                    <p className="mt-1 text-xs text-muted">{desc}</p>
                  </button>
                ))}
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>{isPending ? "Saving..." : "Continue"}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          ) : step === 3 ? (
            <form onSubmit={handleStep3Submit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Nama Cabang Pertama</label>
                  <input
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Kode Cabang</label>
                  <input
                    required
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Zona Waktu Cabang</label>
                  <select
                    value={branchTimezone}
                    onChange={(e) => setBranchTimezone(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  >
                    <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                    <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                    <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Nomor Telepon Cabang</label>
                  <input
                    value={branchPhone}
                    onChange={(e) => setBranchPhone(e.target.value)}
                    placeholder="+6221..."
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Alamat Cabang</label>
                <input
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Jl. Jend. Sudirman No. 1, Jakarta"
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
                <input
                  type="checkbox"
                  checked={loadSampleData}
                  onChange={(e) => setLoadSampleData(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-ink">Muat Data Contoh Trial (Sample Data)</strong>
                  <span className="text-muted">
                    Menambahkan produk, pelanggan, transaksi POS & jurnal contoh bertanda `is_sample_data = true` yang dapat dihapus 1 klik kapan saja selama Trial.
                  </span>
                </span>
              </label>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>{isPending ? "Saving..." : "Continue"}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          ) : step === 4 ? (
            <form onSubmit={handleStep4Submit} className="space-y-4">
              <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
                <p className="font-semibold text-ink">Modul & Peran Aktif untuk {unitType}</p>
                <p className="mt-1 text-muted">
                  Add-on aktif: <span className="font-mono text-ink">{enabledAddons.join(", ") || "None"}</span>
                </p>
                <p className="mt-1 text-muted">
                  Peran cabang aktif: <span className="font-mono text-ink">{activeRoles.join(", ")}</span>
                </p>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>{isPending ? "Saving..." : totalSteps === 6 ? "Continue (Auto-Skip Step 5)" : "Continue"}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          ) : step === 5 ? (
            <form onSubmit={handleStep5Submit} className="space-y-4">
              <p className="text-xs text-muted">
                Formula baku terkunci: <span className="font-mono font-semibold text-ink">Hard Cap = 5 × Batas Manajer</span>
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["CONSERVATIVE", "Konservatif", "Batas Rp 5 jt → Hard Cap Rp 25 jt"],
                    ["MODERATE", "Sedang (Rekomendasi)", "Batas Rp 10 jt → Hard Cap Rp 50 jt"],
                    ["FLEXIBLE", "Longgar", "Batas Rp 25 jt → Hard Cap Rp 125 jt"],
                    ["CONFIGURE_LATER", "Atur Nanti", "Terapkan Sedang (Rp 10 jt / Rp 50 jt)"],
                  ] as const
                ).map(([code, title, desc]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLimitPreset(code)}
                    className={`rounded-xl border p-3.5 text-left ${
                      limitPreset === code ? "border-accent bg-accent/10" : "border-line bg-bg/60"
                    }`}
                  >
                    <p className="text-sm font-semibold text-ink">{title}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted">{desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Branch Manager SLA (Business Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={branchSla}
                    onChange={(e) => setBranchSla(Number(e.target.value))}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Tenant Admin Escalation SLA (Business Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={taSla}
                    onChange={(e) => setTaSla(Number(e.target.value))}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                >
                  <span>{isPending ? "Saving..." : "Continue"}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          ) : step === 6 ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Nama Staf (Opsional)</label>
                  <input
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Siti Kasir"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Metode Login</label>
                  <select
                    value={inviteAuthMode}
                    onChange={(e) => setInviteAuthMode(e.target.value as "email" | "staff_id")}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  >
                    <option value="staff_id">Staff ID / PIN (Kasir & Gudang)</option>
                    <option value="email">Work Email (Manajer / Back-Office)</option>
                  </select>
                </div>
                {inviteAuthMode === "email" ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">Work Email</label>
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="manajer@kopinusantara.co.id"
                      className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">Staff ID</label>
                      <input
                        value={inviteStaffId}
                        onChange={(e) => setInviteStaffId(e.target.value.toUpperCase())}
                        className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">PIN POS (6 Digit)</label>
                      <input
                        value={invitePosPin}
                        onChange={(e) => setInvitePosPin(e.target.value)}
                        className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Peran Cabang</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink"
                  >
                    <option value="CASHIER">POS Cashier</option>
                    <option value="WAREHOUSE_STAFF">Warehouse Staff</option>
                    <option value="BRANCH_MANAGER">Branch Manager</option>
                    <option value="ACCOUNTANT">Branch Accountant</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(totalSteps === 6 ? 4 : 5)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleStep6Submit(true)}
                    className="inline-flex min-h-10 items-center rounded-lg border border-line-strong px-4 text-xs font-medium text-muted hover:text-ink"
                  >
                    Skip & Invite Later
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleStep6Submit(false)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
                  >
                    <span>{isPending ? "Saving..." : "Save & Continue"}</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <Shield className="size-3.5 text-accent" aria-hidden />
                    <span>Entitas & Tata Kelola SoD</span>
                  </p>
                  <p className="mt-2 text-muted">
                    {legalName || state?.tenant.legal_name} ({entityType} · {sodProfile})
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-muted">Slug: {slug || state?.tenant.slug}</p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
                  <p className="font-semibold text-ink">Unit Bisnis & Cabang Pertama</p>
                  <p className="mt-2 text-muted">
                    {unitName} ({unitType})
                  </p>
                  <p className="mt-1 text-muted">
                    {branchName} ({branchCode}) · {branchTimezone}
                  </p>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(6)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleLaunch}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)]"
                >
                  <Rocket className="size-4" aria-hidden />
                  <span>{isPending ? "Launching..." : "Launch JapraERP Workspace"}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

