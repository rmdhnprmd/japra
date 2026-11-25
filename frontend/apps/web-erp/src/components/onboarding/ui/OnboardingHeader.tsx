"use client";

import { Check, Trash2 } from "lucide-react";
import { STEP_META } from "../onboardingConstants";

interface OnboardingHeaderProps {
  step: number;
  displayStepNumber: number;
  totalSteps: number;
  hasSampleData: boolean;
  isPending: boolean;
  onSelectStep?: (targetStep: number) => void;
  onPurgeSampleData: () => void;
}

export function OnboardingHeader({
  step,
  displayStepNumber,
  totalSteps,
  hasSampleData,
  isPending,
  onSelectStep,
  onPurgeSampleData,
}: OnboardingHeaderProps) {
  const progressPercent = Math.round((displayStepNumber / totalSteps) * 100);
  const currentMeta = STEP_META[step] ?? STEP_META[1];
  const visibleSteps = [1, 2, 3, 4, ...(totalSteps === 7 ? [5] : []), 6, 7];

  return (
    <div className="space-y-4">
      {/* Interactive step pills */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
              Step {displayStepNumber} of {totalSteps}
            </span>
            <span className="font-mono text-[11px] text-muted">
              {totalSteps === 6 ? "1-Approver Fast Setup" : "Multi-Approver Dual Control"}
            </span>
          </div>

          {hasSampleData ? (
            <button
              type="button"
              disabled={isPending}
              onClick={onPurgeSampleData}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-warning/40 bg-tint-peach px-2.5 text-[11.5px] font-semibold text-[var(--tint-ink-peach)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden />
              <span>Clear Sample Data</span>
            </button>
          ) : null}
        </div>

        {/* Segmented step bar */}
        <nav aria-label="Onboarding steps" className="grid grid-cols-7 gap-1.5">
          {visibleSteps.map((sNum, idx) => {
            const isCompleted = sNum < step;
            const isCurrent = sNum === step;
            const meta = STEP_META[sNum];
            return (
              <button
                key={sNum}
                type="button"
                disabled={!onSelectStep || isPending}
                onClick={() => onSelectStep?.(sNum)}
                title={`Step ${idx + 1}: ${meta.shortLabel}`}
                aria-current={isCurrent ? "step" : undefined}
                className={`group flex flex-col gap-1 text-left transition-opacity ${
                  onSelectStep ? "cursor-pointer" : "cursor-default"
                }`}
              >
                <div
                  className={`h-1.5 w-full rounded-full transition-colors ${
                    isCurrent
                      ? "bg-accent"
                      : isCompleted
                        ? "bg-positive/80 group-hover:bg-positive"
                        : "bg-line group-hover:bg-line-strong"
                  }`}
                />
                <div className="hidden items-center gap-1 sm:flex">
                  {isCompleted ? (
                    <Check className="size-2.5 shrink-0 text-positive" aria-hidden />
                  ) : null}
                  <span
                    className={`truncate font-mono text-[10px] ${
                      isCurrent
                        ? "font-semibold text-ink"
                        : isCompleted
                          ? "text-muted"
                          : "text-muted/60"
                    }`}
                  >
                    {idx + 1}. {meta.shortLabel}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Step heading & subtitle */}
      <div className="pt-1">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-[24px] leading-[1.18] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            {currentMeta.title}
          </h1>
          <span className="shrink-0 font-mono text-[11px] font-medium text-muted">
            {progressPercent}%
          </span>
        </div>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          {currentMeta.description}
        </p>
      </div>
    </div>
  );
}
