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
          className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {statusMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{statusMessage}</span>
        </div>
      ) : null}
    </>
  );
}

