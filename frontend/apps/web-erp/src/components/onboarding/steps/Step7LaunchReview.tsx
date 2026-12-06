"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import { CheckCircle2, Rocket } from "lucide-react";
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
import { Step7SummaryGrid } from "./Step7SummaryGrid";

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
    <div className="space-y-3.5">
      <Step7SummaryGrid
        step1={step1}
        step2={step2}
        step3={step3}
        step5={step5}
        totalSteps={totalSteps}
        serverTenant={serverTenant}
        legalName={legalName}
        slug={slug}
        unitTitle={unitMeta.title}
        coreModuleCount={catalog.coreModules.length}
        activeAddonCount={activeAddonCount}
        activeRoleCount={activeRoleCount}
        invitedStaffCount={invitedStaffCount}
        managerLimitLabel={limitMeta.managerLimitLabel}
        hardCapLabel={limitMeta.hardCapLabel}
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-positive/35 bg-tint-mint/55 px-3.5 py-2.5 text-xs text-[var(--tint-ink-mint)]">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
        <div className="space-y-0.5">
          <p className="font-semibold">Ready to launch</p>
          <p className="text-[11px] opacity-90">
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
        submitClassName="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
      />
    </div>
  );
}
