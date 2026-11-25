"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import {
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Layers,
  MapPin,
  Quote,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { CSSProperties } from "react";
import "@/styles/auth.css";
import { DOT_GRID_STYLE } from "@/components/auth/showcase/showcaseData";
import { HoloCard } from "@/components/ui/HoloCard";
import {
  BUSINESS_UNIT_OPTIONS,
  MANAGER_LIMIT_PRESETS,
  STEP_META,
  TIMEZONE_OPTIONS,
  UNIT_CATALOG_MAP,
} from "../onboardingConstants";
import type { OnboardingFormState } from "../onboardingTypes";

interface OnboardingShowcasePanelProps {
  step: number;
  displayStepNumber: number;
  totalSteps: number;
  form: OnboardingFormState;
  serverTenant?: OnboardingStateDto["tenant"];
  launched: boolean;
}

export function OnboardingShowcasePanel({
  step,
  displayStepNumber,
  totalSteps,
  form,
  serverTenant,
  launched,
}: OnboardingShowcasePanelProps) {
  const { step1, step2, step3, step4, step5, step6 } = form;
  const activeUnitMeta =
    BUSINESS_UNIT_OPTIONS.find((u) => u.code === step2.unitType) ?? BUSINESS_UNIT_OPTIONS[0];
  const unitCatalog = UNIT_CATALOG_MAP[step2.unitType];
  const activeLimitMeta =
    MANAGER_LIMIT_PRESETS.find((p) => p.code === step5.limitPreset) ?? MANAGER_LIMIT_PRESETS[1];
  const activeTzMeta =
    TIMEZONE_OPTIONS.find((t) => t.value === step3.branchTimezone) ?? TIMEZONE_OPTIONS[0];

  const displayCompany =
    step1.displayName.trim() ||
    step1.legalName.trim() ||
    serverTenant?.display_name ||
    serverTenant?.legal_name ||
    "Kopi Nusantara";
  const displaySlug = step1.slug.trim() || serverTenant?.slug || "kopi-nusantara";

  const stepChecklist = [1, 2, 3, 4, ...(totalSteps === 7 ? [5] : []), 6, 7];

  return (
    <aside
      aria-label="Live workspace preview"
      className="relative hidden min-w-0 overflow-hidden rounded-[14px] border border-line bg-[var(--band)] p-8 lg:flex lg:h-full lg:flex-col lg:justify-between xl:p-9"
    >
      {/* Dot grid surface */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={DOT_GRID_STYLE}
      />

      {/* Top live status pill */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] font-medium text-muted shadow-xs">
          <span className="relative flex size-2 shrink-0" aria-hidden>
            <span className="ping-dot absolute inline-flex size-full animate-ping rounded-full bg-positive opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-positive" />
          </span>
          <span>
            {launched
              ? "Workspace Live · Portal Ready"
              : `Auto-Save On · Step ${displayStepNumber} of ${totalSteps}`}
          </span>
        </div>

        <span className="rounded-md border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-accent">
          {step1.entityType} · {step1.sodProfile} SoD
        </span>
      </div>

      {/* Center stacked HoloCard blueprint */}
      <div
        key={`${step}-${step1.entityType}-${step2.unitType}-${launched}`}
        className="relative z-10 mx-auto my-5 w-full max-w-[540px] space-y-4"
      >
        {/* Primary Live Blueprint Card */}
        <HoloCard className="auth-card-enter w-[92%]" surfaceClassName="shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-muted uppercase">
                WORKSPACE PREVIEW
              </div>
              <div className="mt-0.5 truncate font-display text-[15px] font-semibold text-ink">
                {displayCompany}
              </div>
            </div>
            <span className="auth-kpi-badge shrink-0 rounded-full bg-tint-lavender px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--tint-ink-lavender)]">
              app.japra.com/{displaySlug}
            </span>
          </div>

          <dl className="mt-3.5 grid grid-cols-2 gap-2.5 text-[11.5px]">
            <div className="rounded-lg border border-line bg-bg/60 p-2.5">
              <dt className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                <ShieldCheck className="size-3 text-accent" aria-hidden />
                <span>APPROVAL MODE</span>
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {totalSteps === 6 ? "1-Approver Fast Setup" : "Multi-Approver Control"}
              </dd>
              <dd className="mt-0.5 font-mono text-[10px] text-muted">
                PIN: {step1.onlinePin.length >= 6 || serverTenant?.has_online_pin ? "Active (6+ digits)" : "Not set"}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-bg/60 p-2.5">
              <dt className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                <Building2 className="size-3 text-accent" aria-hidden />
                <span>BUSINESS UNIT</span>
              </dt>
              <dd className="mt-1 truncate font-medium text-ink">{step2.unitName}</dd>
              <dd className="mt-0.5 font-mono text-[10px] text-positive">
                {activeUnitMeta.title} ({step2.unitType})
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-bg/60 p-2.5">
              <dt className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                <MapPin className="size-3 text-accent" aria-hidden />
                <span>FIRST BRANCH</span>
              </dt>
              <dd className="mt-1 truncate font-medium text-ink">
                {step3.branchName} ({step3.branchCode})
              </dd>
              <dd className="mt-0.5 font-mono text-[10px] text-muted">
                {activeTzMeta.short} · {step3.loadSampleData ? "Sample Data On" : "Empty Workspace"}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-bg/60 p-2.5">
              <dt className="flex items-center gap-1.5 font-mono text-[10px] text-muted">
                <KeyRound className="size-3 text-accent" aria-hidden />
                <span>APPROVAL CAP</span>
              </dt>
              <dd className="mt-1 font-mono text-[11px] font-semibold text-ink">
                {totalSteps === 6 ? "IDR 10M → 50M" : `${activeLimitMeta.managerLimitLabel.replace("IDR ", "")} → 5×`}
              </dd>
              <dd className="mt-0.5 font-mono text-[10px] text-muted">
                SLA: {step5.branchSla}d Branch / {step5.taSla}d Admin
              </dd>
            </div>
          </dl>

          {/* Active Modules & Roles pill bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg/40 px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
              <Layers className="size-3 text-accent" aria-hidden />
              <span>
                {unitCatalog.coreModules.length} Core + {step4.enabledAddons.length} Add-ons
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-ink">
              <Users className="size-3 text-positive" aria-hidden />
              <span>{step4.activeRoles.length} Active Roles</span>
            </span>
          </div>
        </HoloCard>

        {/* Secondary Contextual Progress Card */}
        <HoloCard
          className="auth-card-enter-delayed relative z-10 ml-auto w-[88%]"
          surfaceClassName="shadow-[var(--shadow-glass)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
              <Sparkles className="size-3.5 text-accent" aria-hidden />
              <span>Setup Checklist</span>
            </span>
            <span className="rounded-full bg-tint-mint px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--tint-ink-mint)]">
              {Math.round((displayStepNumber / totalSteps) * 100)}% Done
            </span>
          </div>

          <ul className="mt-2.5 grid grid-cols-2 gap-1.5">
            {stepChecklist.map((sNum, idx) => {
              const isDone = launched || sNum < step;
              const isCurrent = !launched && sNum === step;
              const meta = STEP_META[sNum];
              return (
                <li
                  key={sNum}
                  style={{ "--i": idx } as CSSProperties}
                  className={`auth-stagger-item flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    isCurrent
                      ? "border-accent bg-accent-soft/40 text-ink"
                      : isDone
                        ? "border-line bg-bg/60 text-ink"
                        : "border-line/60 bg-bg/30 text-muted"
                  }`}
                >
                  <span className="truncate font-medium">
                    {idx + 1}. {meta.shortLabel}
                  </span>
                  {isDone ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-positive" aria-hidden />
                  ) : isCurrent ? (
                    <Clock className="size-3.5 shrink-0 text-accent" aria-hidden />
                  ) : (
                    <span className="font-mono text-[10px] text-muted/60">—</span>
                  )}
                </li>
              );
            })}
          </ul>

          {step === 6 && (
            <div className="mt-2.5 rounded-lg border border-line bg-bg/60 px-3 py-2 font-mono text-[10.5px] text-muted">
              {step6.inviteName.trim()
                ? `Pending invite: ${step6.inviteName} (${step6.inviteRole} · ${step6.inviteAuthMode === "email" ? step6.inviteEmail || "Email" : step6.inviteStaffId})`
                : "Tip: Skip invites to test every role in Sandbox Preview (SANDBOX-POS-01)."}
            </div>
          )}
        </HoloCard>
      </div>

      {/* Bottom operator note */}
      <figure className="relative z-10 space-y-2.5">
        <Quote className="size-4.5 text-accent" aria-hidden />
        <blockquote className="text-[14px] leading-[1.45] font-medium text-ink">
          Each step saves automatically. You can switch between 1-Approver Fast Setup and
          Multi-Approver Control anytime without losing branch data.
        </blockquote>
        <figcaption className="flex items-center justify-between gap-3 pt-0.5 text-[11.5px] text-muted">
          <span>JapraERP Multi-Branch Cloud · Tax Vault Encrypted</span>
          <span className="font-mono text-[10.5px] text-accent">14-Day Free Trial</span>
        </figcaption>
      </figure>
    </aside>
  );
}
