"use client";

import { Lock, ShieldAlert } from "lucide-react";
import {
  APPROVAL_GOVERNED_TRANSACTIONS,
  MANAGER_LIMIT_PRESETS,
} from "../onboardingConstants";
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
    <form onSubmit={onSubmit} className="space-y-3.5">
      {/* Formula Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg/60 px-3.5 py-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Lock className="size-3.5 text-accent" aria-hidden />
          <span>Rule:</span>
          <strong className="font-mono text-ink">Hard Cap = 5 × Manager Limit</strong>
        </span>
        <span className="font-mono text-[10px] text-accent">
          Above Hard Cap requires 2FA + PIN
        </span>
      </div>

      {/* Preset Cards */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {MANAGER_LIMIT_PRESETS.map(
          ({ code, title, badge, managerLimitLabel, hardCapLabel, description }) => {
            const selected = values.limitPreset === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ limitPreset: code })}
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                  selected
                    ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                    : "border-line bg-bg/60 hover:border-line-strong"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[13.5px] font-semibold text-ink">{title}</span>
                    {badge ? (
                      <span className="rounded bg-tint-mint px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--tint-ink-mint)]">
                        {badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted">{description}</p>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-line/70 pt-2 font-mono text-[10.5px]">
                  <div>
                    <span className="block text-[9.5px] text-muted">MANAGER LIMIT</span>
                    <span className="font-semibold text-ink">{managerLimitLabel}</span>
                  </div>
                  <div>
                    <span className="block text-[9.5px] text-muted">HARD CAP (5×)</span>
                    <span className="font-semibold text-accent">{hardCapLabel}</span>
                  </div>
                </div>
              </button>
            );
          },
        )}
      </div>

      {/* Governed transaction types */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <ShieldAlert className="size-3.5 text-accent" aria-hidden />
          <span>Governs:</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {APPROVAL_GOVERNED_TRANSACTIONS.map((tx) => (
            <span
              key={tx}
              className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-muted"
            >
              {tx}
            </span>
          ))}
        </div>
      </div>

      {/* SLA Inputs */}
      <div className="grid gap-3 sm:grid-cols-2">
        <OnboardingField label="Branch Manager SLA" hint="Business days (1–5)">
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

        <OnboardingField label="Admin Escalation SLA" hint="Business days (1–5)">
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

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitLabel="Save & Continue"
      />
    </form>
  );
}
