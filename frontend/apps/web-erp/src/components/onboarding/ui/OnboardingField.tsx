"use client";

import { useId } from "react";

export const ONBOARDING_INPUT_CLASS =
  "w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-ink";

export const ONBOARDING_MONO_INPUT_CLASS =
  "w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-ink";

interface OnboardingFieldProps {
  label: string;
  children: (id: string) => React.ReactNode;
}

export function OnboardingField({ label, children }: OnboardingFieldProps) {
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

