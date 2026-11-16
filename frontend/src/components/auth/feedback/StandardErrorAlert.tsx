"use client";

import { Ban, ShieldAlert, X } from "lucide-react";
import type { AuthErrorPayload } from "@/lib/auth/types";

interface StandardErrorAlertProps {
  error: AuthErrorPayload;
  onDismiss: () => void;
}

export function StandardErrorAlert({ error, onDismiss }: StandardErrorAlertProps) {
  const Icon = error.code === "SUBSCRIPTION_HARD_SUSPENDED" ? Ban : ShieldAlert;

  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-line bg-surface p-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center rounded border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger">
          {error.httpStatus} {error.code}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="inline-flex size-6 items-center justify-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      <div className="mt-2.5 rounded-lg border border-danger/60 bg-danger-soft p-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-danger-ink">{error.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-danger-ink/90">
              {error.message}
            </p>
          </div>
        </div>
      </div>

      {error.metaLabel && error.metaValue ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-[10.5px]">
          <span className="text-muted">{error.metaLabel}</span>
          <span className="font-semibold text-ink">{error.metaValue}</span>
        </div>
      ) : null}
    </div>
  );
}

