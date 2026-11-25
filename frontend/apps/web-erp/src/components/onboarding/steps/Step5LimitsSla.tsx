"use client";

import { MANAGER_LIMIT_PRESETS } from "../onboardingConstants";
import type { Step5FormState } from "../onboardingTypes";
import { ONBOARDING_INPUT_CLASS, OnboardingField } from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step5LimitsSlaProps {
  values: Step5FormState;
  isPending: boolean;
  onChange: (patch: Partial<Step5FormState>) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step5LimitsSla({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step5LimitsSlaProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="text-xs text-muted">
        Formula baku terkunci:{" "}
        <span className="font-mono font-semibold text-ink">Hard Cap = 5 × Batas Manajer</span>
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {MANAGER_LIMIT_PRESETS.map(({ code, title, description }) => (
          <button
            key={code}
            type="button"
            onClick={() => onChange({ limitPreset: code })}
            className={`rounded-xl border p-3.5 text-left ${
              values.limitPreset === code ? "border-accent bg-accent/10" : "border-line bg-bg/60"
            }`}
          >
            <p className="text-sm font-semibold text-ink">{title}</p>
            <p className="mt-1 font-mono text-[11px] text-muted">{description}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <OnboardingField label="Branch Manager SLA (Business Days)">
          {(id) => (
            <input
              id={id}
              type="number"
              min={1}
              max={5}
              value={values.branchSla}
              onChange={(e) => onChange({ branchSla: Number(e.target.value) })}
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Tenant Admin Escalation SLA (Business Days)">
          {(id) => (
            <input
              id={id}
              type="number"
              min={1}
              max={5}
              value={values.taSla}
              onChange={(e) => onChange({ taSla: Number(e.target.value) })}
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      </div>

      <OnboardingStepFooter onBack={onBack} isPending={isPending} />
    </form>
  );
}

