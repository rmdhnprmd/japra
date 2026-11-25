"use client";

import { CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import { Spinner } from "../primitives/Spinner";
import { TURNSTILE_SITE_KEY, useTurnstileToken } from "./useTurnstileToken";

interface TurnstileWidgetProps {
  disabled?: boolean;
  onTokenChange: (token: string | null) => void;
}

export function TurnstileWidget({ disabled = false, onTokenChange }: TurnstileWidgetProps) {
  const { status, containerRef, retry } = useTurnstileToken(onTokenChange);

  if (TURNSTILE_SITE_KEY) {
    return (
      <div className="space-y-1.5">
        <div
          ref={containerRef}
          className="min-h-[65px] overflow-hidden rounded-lg border border-line bg-surface-2/60 p-2"
        />
        {status === "error" ? (
          <div className="flex items-center justify-between text-[11.5px] text-danger">
            <span>Turnstile verification expired or failed.</span>
            <button
              type="button"
              disabled={disabled}
              onClick={retry}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              <RefreshCw className="size-3" aria-hidden />
              <span>Retry</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/70 px-3.5 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {status === "verifying" ? (
          <Spinner className="size-4 shrink-0 text-accent" />
        ) : (
          <CheckCircle2 className="size-4 shrink-0 text-positive" aria-hidden />
        )}
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-ink">
            {status === "verifying"
              ? "Cloudflare Turnstile · Verifying session..."
              : "Success · Human verified"}
          </p>
          <p className="truncate text-[10.5px] text-muted">
            Non-interactive anti-bot check (no image CAPTCHA)
          </p>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className="flex items-center justify-end gap-1 font-mono text-[10.5px] font-semibold text-ink">
          <ShieldCheck className="size-3 text-accent" aria-hidden />
          <span>Cloudflare</span>
        </div>
        <div className="font-mono text-[9.5px] text-muted">Turnstile · Privacy</div>
      </div>
    </div>
  );
}
