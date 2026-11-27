"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { AlertTriangle, Info, RefreshCw, ShieldAlert } from "lucide-react";

interface StructuredBlockBannerProps {
  payload: StructuredBlockPayload;
  onDismiss?: () => void;
}

export function StructuredBlockBanner({ payload, onDismiss }: StructuredBlockBannerProps) {
  const toneClasses =
    payload.response_category === "BLOCK"
      ? "border-danger-border bg-danger-soft text-danger-ink"
      : payload.response_category === "ESCALATE"
        ? "border-warning/40 bg-tint-peach/80 text-[var(--tint-ink-peach)]"
        : payload.response_category === "CONTEXT"
          ? "border-accent/40 bg-tint-lavender/80 text-[var(--tint-ink-lavender)]"
          : "border-positive/40 bg-tint-mint/80 text-[var(--tint-ink-mint)]";

  const Icon =
    payload.response_category === "BLOCK"
      ? ShieldAlert
      : payload.response_category === "ESCALATE"
        ? AlertTriangle
        : payload.response_category === "CONTEXT"
          ? RefreshCw
          : Info;

  return (
    <div
      role="alert"
      className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${toneClasses}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold tracking-tight">
                {payload.rule_code}
              </span>
              <span className="rounded bg-[var(--banner-pill-bg)] px-1.5 py-0.5 font-mono text-[10px] uppercase">
                {payload.response_category}
              </span>
              {payload.next_step_actor !== "NONE" ? (
                <span className="font-mono text-[10px] opacity-85">
                  Next: {payload.next_step_actor}
                </span>
              ) : null}
            </div>
            <p className="text-[12.5px] font-medium">{payload.user_message}</p>
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded px-2 py-1 text-[11px] font-medium opacity-75 transition hover:bg-[var(--banner-chip-bg)] hover:opacity-100"
          >
            Dismiss
          </button>
        ) : null}
      </div>
    </div>
  );
}

