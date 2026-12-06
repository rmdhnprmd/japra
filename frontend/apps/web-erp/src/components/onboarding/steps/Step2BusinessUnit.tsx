"use client";

import type { BusinessUnitType } from "@japra/api-contract";
import { Briefcase, CheckCircle2, Factory, Store, Wrench } from "lucide-react";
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

function UnitIcon({ code }: { code: BusinessUnitType }) {
  const cls = "size-4 text-accent";
  switch (code) {
    case "RETAIL":
      return <Store className={cls} aria-hidden />;
    case "SERVICES":
      return <Wrench className={cls} aria-hidden />;
    case "MANUFACTURING":
      return <Factory className={cls} aria-hidden />;
    case "AGENCY":
      return <Briefcase className={cls} aria-hidden />;
  }
}

export function Step2BusinessUnit({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step2BusinessUnitProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      <OnboardingField
        label="Business unit name"
        hint="e.g. Retail Division, F&B Outlets, or Central Plant"
      >
        {(id) => (
          <input
            id={id}
            required
            value={values.unitName}
            onChange={(e) => onChange({ unitName: e.target.value })}
            placeholder="Main Business Unit"
            className={ONBOARDING_INPUT_CLASS}
          />
        )}
      </OnboardingField>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-ink">
            Operating model
          </span>
          <span className="font-mono text-[10px] text-muted">
            All 4 models open during Trial
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {BUSINESS_UNIT_OPTIONS.map(({ code, title, badge, description, highlights }) => {
            const selected = values.unitType === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ unitType: code })}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  selected
                    ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                    : "border-line bg-bg/60 hover:border-line-strong hover:bg-surface-2/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-[13.5px] font-semibold text-ink">
                      <UnitIcon code={code} />
                      <span>{title}</span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        selected
                          ? "bg-tint-lavender text-[var(--tint-ink-lavender)]"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-snug text-muted">{description}</p>
                </div>

                <ul className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line/70 pt-2">
                  {highlights.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-ink/90"
                    >
                      <CheckCircle2 className="size-2.5 text-positive" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitLabel="Save & Continue"
      />
    </form>
  );
}
