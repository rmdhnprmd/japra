"use client";

import Link from "next/link";
import { ArrowRight, ShieldAlert, X } from "lucide-react";
import type { SignupErrorPayload } from "@/lib/auth/types";

interface SignupErrorBannerProps {
  error: SignupErrorPayload;
  onDismiss: () => void;
}

export function SignupErrorBanner({ error, onDismiss }: SignupErrorBannerProps) {
  const isConflict = error.code === "EMAIL_ALREADY_REGISTERED_GLOBALLY";
  const badgeText =
    error.httpStatus > 0 ? `${error.httpStatus} ${error.code}` : error.code;

  return (
    <div
      role="alert"
      className="mb-5 rounded-xl border border-line bg-surface p-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center rounded border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-danger">
          {badgeText}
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
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-danger-ink">{error.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-danger-ink/90">
              {error.message}
            </p>
          </div>
        </div>
      </div>

      {isConflict ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[11px]">
          <span className="font-mono text-[10.5px] text-muted">
            Neutral guard · No tenant name leaked
          </span>
          <Link
            href="/login"
            className="inline-flex items-center gap-1 font-medium text-accent transition-colors hover:underline"
          >
            <span>Sign in / Reset password</span>
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

