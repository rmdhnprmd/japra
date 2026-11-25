"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";

interface OnboardingStepFooterProps {
  onBack?: () => void;
  isPending: boolean;
  submitLabel?: string;
  pendingLabel?: string;
  submitType?: "submit" | "button";
  onSubmitClick?: () => void;
  submitIcon?: React.ReactNode;
  submitClassName?: string;
  secondaryAction?: React.ReactNode;
}

export function OnboardingStepFooter({
  onBack,
  isPending,
  submitLabel = "Continue",
  pendingLabel = "Saving...",
  submitType = "submit",
  onSubmitClick,
  submitIcon,
  submitClassName,
  secondaryAction,
}: OnboardingStepFooterProps) {
  return (
    <div
      className={`flex flex-wrap gap-2 pt-2 ${onBack ? "justify-between" : "justify-end"}`}
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-xs font-medium text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>Back</span>
        </button>
      ) : null}

      <div className="flex gap-2">
        {secondaryAction}
        <button
          type={submitType}
          disabled={isPending}
          onClick={submitType === "button" ? onSubmitClick : undefined}
          className={
            submitClassName ??
            "inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
          }
        >
          {submitIcon}
          <span>{isPending ? pendingLabel : submitLabel}</span>
          {!submitIcon ? <ArrowRight className="size-4" aria-hidden /> : null}
        </button>
      </div>
    </div>
  );
}

