"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Layers,
  MapPin,
  Rocket,
  Shield,
  Users,
} from "lucide-react";
import {
  BUSINESS_UNIT_OPTIONS,
  MANAGER_LIMIT_PRESETS,
  UNIT_CATALOG_MAP,
} from "../onboardingConstants";
import type {
  Step1FormState,
  Step2FormState,
  Step3FormState,
  Step4FormState,
  Step5FormState,
} from "../onboardingTypes";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step7LaunchReviewProps {
  step1: Step1FormState;
  step2: Step2FormState;
  step3: Step3FormState;
  step4?: Step4FormState;
  step5?: Step5FormState;
  totalSteps?: number;
  serverTenant?: OnboardingStateDto["tenant"];
  invitedStaffCount?: number;
  isPending: boolean;
  onBack: () => void;
  onLaunch: () => void;
}

export function Step7LaunchReview({
  step1,
  step2,
  step3,
  step4,
  step5,
  totalSteps = 6,
  serverTenant,
  invitedStaffCount = 0,
  isPending,
  onBack,
  onLaunch,
}: Step7LaunchReviewProps) {
  const unitMeta =
    BUSINESS_UNIT_OPTIONS.find((u) => u.code === step2.unitType) ?? BUSINESS_UNIT_OPTIONS[0];
  const catalog = UNIT_CATALOG_MAP[step2.unitType] ?? UNIT_CATALOG_MAP.RETAIL;
  const limitMeta =
    MANAGER_LIMIT_PRESETS.find((p) => p.code === (step5?.limitPreset ?? "MODERATE")) ??
    MANAGER_LIMIT_PRESETS[1];

  const legalName = step1.legalName || serverTenant?.legal_name || "Kopi Nusantara";
  const slug = step1.slug || serverTenant?.slug || "kopi-nusantara";
  const activeAddonCount = step4?.enabledAddons.length ?? catalog.defaultAddons.length;
  const activeRoleCount = step4?.activeRoles.length ?? catalog.defaultRoles.length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Card 1: Entity & Governance */}
        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Shield className="size-3.5 text-accent" aria-hidden />
              <span>Entity &amp; Governance</span>
            </p>
            <span className="rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tint-ink-lavender)]">
              {step1.entityType} · {step1.sodProfile}
            </span>
          </div>
          <p className="mt-2 font-medium text-ink">{legalName}</p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            URL: <span className="text-ink">app.japra.com/{slug}</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Admin PIN: <span className="text-positive">Active</span> · Auditor:{" "}
            {step1.auditorEmail || serverTenant?.auditor_email || "None (Trial)"}
          </p>
        </div>

        {/* Card 2: Unit & First Branch */}
        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Building2 className="size-3.5 text-accent" aria-hidden />
              <span>Unit &amp; First Branch</span>
            </p>
            <span className="rounded bg-tint-mint px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tint-ink-mint)]">
              {step2.unitType}
            </span>
          </div>
          <p className="mt-2 font-medium text-ink">
            {step2.unitName} · {unitMeta.title}
          </p>
          <p className="mt-1 flex items-center gap-1 text-muted">
            <MapPin className="size-3 shrink-0 text-accent" aria-hidden />
            <span className="truncate">
              {step3.branchName} ({step3.branchCode}) · {step3.branchTimezone}
            </span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Sample data:{" "}
            <span className="text-ink">
              {step3.loadSampleData || serverTenant?.has_sample_data
                ? "Loaded (1-click purge)"
                : "Empty workspace"}
            </span>
          </p>
        </div>

        {/* Card 3: Modules & Roles */}
        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <Layers className="size-3.5 text-accent" aria-hidden />
            <span>Modules &amp; Roles</span>
          </p>
          <p className="mt-2 text-muted">
            <strong className="text-ink">{catalog.coreModules.length} Core</strong> +{" "}
            <strong className="text-ink">{activeAddonCount} Add-ons</strong> active
          </p>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted">
            <Users className="size-3 text-positive" aria-hidden />
            <span>
              {activeRoleCount} roles ready ·{" "}
              {invitedStaffCount > 0
                ? `${invitedStaffCount} invited`
                : "Sandbox Role Preview on"}
            </span>
          </p>
        </div>

        {/* Card 4: Approval Limits & SLAs */}
        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <KeyRound className="size-3.5 text-accent" aria-hidden />
            <span>Approval Limits &amp; SLAs</span>
          </p>
          <p className="mt-2 font-mono text-[11.5px] text-ink">
            Limit:{" "}
            <strong>
              {totalSteps === 6 ? "IDR 10,000,000" : limitMeta.managerLimitLabel}
            </strong>{" "}
            → Cap:{" "}
            <strong className="text-accent">
              {totalSteps === 6 ? "IDR 50,000,000" : limitMeta.hardCapLabel}
            </strong>
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            SLA: {step5?.branchSla ?? 1}d Branch · {step5?.taSla ?? 1}d Admin
          </p>
        </div>
      </div>

      {/* Pre-launch guarantee banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-positive/35 bg-tint-mint/55 p-3.5 text-xs text-[var(--tint-ink-mint)]">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
        <div className="space-y-0.5">
          <p className="font-semibold">Ready to launch</p>
          <p className="text-[11.5px] opacity-90">
            Activates your workspace, sends pending team invites, and opens your Executive
            Dashboard.
          </p>
        </div>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitType="button"
        onSubmitClick={onLaunch}
        submitLabel="Launch Workspace"
        pendingLabel="Launching..."
        submitIcon={<Rocket className="size-4" aria-hidden />}
        submitClassName="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-6 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
      />
    </div>
  );
}
