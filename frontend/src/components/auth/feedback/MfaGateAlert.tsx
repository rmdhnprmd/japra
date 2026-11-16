"use client";

import { Clock, ShieldAlert } from "lucide-react";
import type { AuthErrorPayload } from "@/lib/auth/types";

interface MfaGateAlertProps {
  error: AuthErrorPayload;
  onDismiss: () => void;
  onReturnToWorkspace?: () => void;
  onStartMfaSetup?: () => void;
}

export function MfaGateAlert({
  error,
  onDismiss,
  onReturnToWorkspace,
  onStartMfaSetup,
}: MfaGateAlertProps) {
  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow-glass)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10.5px] font-semibold text-danger">
          <ShieldAlert className="size-3" aria-hidden />
          {error.httpStatus} {error.code}
        </span>
        <span className="font-mono text-[10px] font-semibold tracking-wide text-muted">
          HARD-ENFORCED GATE
        </span>
      </div>

      <h2 className="mt-3 text-[15px] font-semibold text-ink">{error.title}</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{error.message}</p>

      {error.pinCooling ? (
        <div className="mt-3 rounded-lg border border-warning/25 bg-tint-peach p-3">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[var(--tint-ink-peach)]">
            <Clock className="size-3.5 shrink-0" aria-hidden />
            <span>
              {error.pinCooling.code} ({error.pinCooling.remainingLabel})
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--tint-ink-peach)]">
            {error.pinCooling.description}
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={onReturnToWorkspace ?? onDismiss}
          className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface-2"
        >
          Return to Workspace
        </button>
        {error.allowsMfaSetup && onStartMfaSetup ? (
          <button
            type="button"
            onClick={onStartMfaSetup}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-danger px-3 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            Set Up 2FA Now
          </button>
        ) : null}
      </div>
    </div>
  );
}

