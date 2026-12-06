"use client";

import type { ReactNode } from "react";
import { useId } from "react";

export const ONBOARDING_INPUT_CLASS =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink placeholder:text-muted/65 transition-colors hover:border-muted focus:border-accent focus:outline-none disabled:opacity-50";

export const ONBOARDING_MONO_INPUT_CLASS =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 font-mono text-[13px] text-ink placeholder:text-muted/65 transition-colors hover:border-muted focus:border-accent focus:outline-none disabled:opacity-50";

interface OnboardingFieldProps {
  label: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
}

export function OnboardingField({ label, hint, children }: OnboardingFieldProps) {
  const id = useId();

  return (
    <div className="space-y-1">
      {hint ? (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className="truncate text-[12px] font-medium text-ink">
            {label}
          </label>
          <span className="shrink-0 font-mono text-[10px] text-muted">{hint}</span>
        </div>
      ) : (
        <label htmlFor={id} className="block text-[12px] font-medium text-ink">
          {label}
        </label>
      )}
      {children(id)}
    </div>
  );
}
