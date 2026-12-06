"use client";

import { Database, Sparkles } from "lucide-react";
import { TIMEZONE_OPTIONS } from "../onboardingConstants";
import type { Step3FormState } from "../onboardingTypes";
import {
  ONBOARDING_INPUT_CLASS,
  ONBOARDING_MONO_INPUT_CLASS,
  OnboardingField,
} from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step3FirstBranchProps {
  values: Step3FormState;
  isPending: boolean;
  onChange: (patch: Partial<Step3FormState>) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step3FirstBranch({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step3FirstBranchProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      <div className="grid gap-3 sm:grid-cols-3">
        <OnboardingField label="Branch name" hint="HQ or outlet">
          {(id) => (
            <input
              id={id}
              required
              value={values.branchName}
              onChange={(e) => onChange({ branchName: e.target.value })}
              placeholder="Main Branch - Jakarta"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Branch code" hint="Receipt code">
          {(id) => (
            <input
              id={id}
              required
              value={values.branchCode}
              onChange={(e) => onChange({ branchCode: e.target.value.toUpperCase() })}
              placeholder="BR-001"
              className={ONBOARDING_MONO_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Branch timezone" hint="POS & SLAs">
          {(id) => (
            <select
              id={id}
              value={values.branchTimezone}
              onChange={(e) => onChange({ branchTimezone: e.target.value })}
              className={ONBOARDING_INPUT_CLASS}
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          )}
        </OnboardingField>

        <div className="sm:col-span-2">
          <OnboardingField label="Street address" hint="Optional · On invoices & receipts">
            {(id) => (
              <input
                id={id}
                value={values.branchAddress}
                onChange={(e) => onChange({ branchAddress: e.target.value })}
                placeholder="Jl. Jend. Sudirman No. 1, Jakarta Selatan"
                className={ONBOARDING_INPUT_CLASS}
              />
            )}
          </OnboardingField>
        </div>

        <OnboardingField label="Phone number" hint="Optional">
          {(id) => (
            <input
              id={id}
              value={values.branchPhone}
              onChange={(e) => onChange({ branchPhone: e.target.value })}
              placeholder="+62 21 555 0192"
              className={ONBOARDING_MONO_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      </div>

      {/* Sample Data Toggle */}
      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg/60 px-3.5 py-3 text-xs transition-colors hover:border-line-strong">
        <input
          type="checkbox"
          checked={values.loadSampleData}
          onChange={(e) => onChange({ loadSampleData: e.target.checked })}
          className="mt-0.5 size-4 shrink-0 rounded border-line-strong accent-[var(--accent)]"
        />
        <span className="space-y-0.5">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            <Database className="size-3.5 text-accent" aria-hidden />
            <span>Load trial sample data</span>
            <span className="inline-flex items-center gap-1 rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[10px] text-[var(--tint-ink-lavender)]">
              <Sparkles className="size-2.5" aria-hidden />
              1-Click Purge
            </span>
          </span>
          <span className="block text-[11px] leading-snug text-muted">
            Seeds demo products, customers, POS sales, and ledger entries (<code className="font-mono text-ink">is_sample_data = true</code>) so your dashboard shows live charts right away. Clear all sample rows in one click anytime during your Trial.
          </span>
        </span>
      </label>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitLabel="Save & Continue"
      />
    </form>
  );
}
