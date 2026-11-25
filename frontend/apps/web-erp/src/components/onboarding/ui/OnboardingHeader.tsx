"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { STEP_LABELS } from "../onboardingConstants";

interface OnboardingHeaderProps {
  step: number;
  displayStepNumber: number;
  totalSteps: number;
  hasSampleData: boolean;
  isPending: boolean;
  onPurgeSampleData: () => void;
}

export function OnboardingHeader({
  step,
  displayStepNumber,
  totalSteps,
  hasSampleData,
  isPending,
  onPurgeSampleData,
}: OnboardingHeaderProps) {
  const progressPercent = Math.round((displayStepNumber / totalSteps) * 100);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
          Step {displayStepNumber} of {totalSteps} ·{" "}
          {totalSteps === 6 ? "Light 1-Approver" : "Standard Governance"}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
          {STEP_LABELS[step] ?? "Onboarding Workspace"}
        </h1>
      </div>

      <div className="flex items-center gap-2">
        {hasSampleData ? (
          <button
            type="button"
            disabled={isPending}
            onClick={onPurgeSampleData}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>Clear Sample Data</span>
          </button>
        ) : null}
        <Link
          href="/login"
          className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-3 text-xs font-medium text-muted hover:text-ink"
        >
          Sign In
        </Link>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </header>
  );
}

