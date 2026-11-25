"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import { Rocket, Shield } from "lucide-react";
import type { Step1FormState, Step2FormState, Step3FormState } from "../onboardingTypes";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step7LaunchReviewProps {
  step1: Step1FormState;
  step2: Step2FormState;
  step3: Step3FormState;
  serverTenant?: OnboardingStateDto["tenant"];
  isPending: boolean;
  onBack: () => void;
  onLaunch: () => void;
}

export function Step7LaunchReview({
  step1,
  step2,
  step3,
  serverTenant,
  isPending,
  onBack,
  onLaunch,
}: Step7LaunchReviewProps) {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <Shield className="size-3.5 text-accent" aria-hidden />
            <span>Entitas & Tata Kelola SoD</span>
          </p>
          <p className="mt-2 text-muted">
            {step1.legalName || serverTenant?.legal_name} ({step1.entityType} · {step1.sodProfile})
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Slug: {step1.slug || serverTenant?.slug}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
          <p className="font-semibold text-ink">Unit Bisnis & Cabang Pertama</p>
          <p className="mt-2 text-muted">
            {step2.unitName} ({step2.unitType})
          </p>
          <p className="mt-1 text-muted">
            {step3.branchName} ({step3.branchCode}) · {step3.branchTimezone}
          </p>
        </div>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitType="button"
        onSubmitClick={onLaunch}
        submitLabel="Launch JapraERP Workspace"
        pendingLabel="Launching..."
        submitIcon={<Rocket className="size-4" aria-hidden />}
        submitClassName="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-6 text-sm font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)]"
      />
    </div>
  );
}

