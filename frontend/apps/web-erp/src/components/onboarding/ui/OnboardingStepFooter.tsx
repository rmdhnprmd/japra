"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Spinner } from "@/components/auth/primitives/Spinner";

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
  submitLabel = "Save & Continue",
  pendingLabel = "Saving step...",
  submitType = "submit",
  onSubmitClick,
  submitIcon,
  submitClassName,
  secondaryAction,
}: OnboardingStepFooterProps) {
  return (
    <div
      className={`flex flex-wrap items-center gap-3 border-t border-line pt-4 ${
        onBack ? "justify-between" : "justify-end"
      }`}
    >
      {onBack ? (
        <button
          type="button"
          disabled={isPending}
          onClick={onBack}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:border-muted hover:bg-surface-2 disabled:opacity-50"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>Back</span>
        </button>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        {secondaryAction}
        <button
          type={submitType}
          disabled={isPending}
          onClick={submitType === "button" ? onSubmitClick : undefined}
          className={
            submitClassName ??
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60"
          }
        >
          {isPending ? <Spinner className="size-4" /> : submitIcon}
          <span>{isPending ? pendingLabel : submitLabel}</span>
          {!isPending && !submitIcon ? <ArrowRight className="size-4" aria-hidden /> : null}
        </button>
      </div>
    </div>
  );
}
