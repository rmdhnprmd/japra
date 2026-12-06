"use client";

import { Spinner } from "@/components/shared/Spinner";
import { ShieldCheck } from "lucide-react";

interface OnboardingRedirectNoticeProps {
  title?: string;
  description?: string;
  statusNote?: string;
}

/** Branded redirecting status card shown when an authenticated workspace has already completed onboarding. */
export function OnboardingRedirectNotice({
  title = "Workspace onboarding is already complete",
  description = "Your branch configuration and role permissions are active. Redirecting you to your workspace...",
  statusNote = "Session verified · Opening active workspace",
}: OnboardingRedirectNoticeProps) {
  return (
    <div role="status" aria-live="polite" className="space-y-5 py-8 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-2 text-accent">
        <Spinner className="size-5" />
      </div>

      <div className="space-y-1.5">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mx-auto max-w-md text-[13.5px] leading-relaxed text-muted">{description}</p>
      </div>

      <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-bg/60 px-4 py-2.5 font-mono text-[11px] text-muted">
        <ShieldCheck className="size-3.5 text-positive" aria-hidden />
        <span>{statusNote}</span>
      </div>
    </div>
  );
}
