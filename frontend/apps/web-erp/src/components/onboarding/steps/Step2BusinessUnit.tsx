"use client";

import { BUSINESS_UNIT_OPTIONS } from "../onboardingConstants";
import type { Step2FormState } from "../onboardingTypes";
import { ONBOARDING_INPUT_CLASS, OnboardingField } from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step2BusinessUnitProps {
  values: Step2FormState;
  isPending: boolean;
  onChange: (patch: Partial<Step2FormState>) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step2BusinessUnit({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step2BusinessUnitProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <OnboardingField label="Nama Unit Bisnis">
        {(id) => (
          <input
            id={id}
            required
            value={values.unitName}
            onChange={(e) => onChange({ unitName: e.target.value })}
            className={ONBOARDING_INPUT_CLASS}
          />
        )}
      </OnboardingField>

      <div className="grid gap-3 sm:grid-cols-2">
        {BUSINESS_UNIT_OPTIONS.map(({ code, title, description }) => (
          <button
            key={code}
            type="button"
            onClick={() => onChange({ unitType: code })}
            className={`rounded-xl border p-4 text-left transition-colors ${
              values.unitType === code ? "border-accent bg-accent/10" : "border-line bg-bg/60"
            }`}
          >
            <p className="font-display text-sm font-semibold text-ink">{title}</p>
            <p className="mt-1 text-xs text-muted">{description}</p>
          </button>
        ))}
      </div>

      <OnboardingStepFooter onBack={onBack} isPending={isPending} />
    </form>
  );
}

