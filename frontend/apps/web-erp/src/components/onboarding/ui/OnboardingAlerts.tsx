"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface OnboardingAlertsProps {
  errorMessage: string | null;
  statusMessage: string | null;
}

export function OnboardingAlerts({ errorMessage, statusMessage }: OnboardingAlertsProps) {
  return (
    <>
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft p-3.5 text-[12.5px] text-danger-ink"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-positive/35 bg-tint-mint p-3.5 text-[12.5px] text-[var(--tint-ink-mint)]"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
          <span>{statusMessage}</span>
        </div>
      ) : null}
    </>
  );
}
