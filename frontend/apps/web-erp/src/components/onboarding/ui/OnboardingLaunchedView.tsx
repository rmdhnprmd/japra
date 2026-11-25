"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, LayoutDashboard, ShieldCheck } from "lucide-react";

export function OnboardingLaunchedView() {
  return (
    <div className="space-y-5 py-6 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-positive/35 bg-tint-mint text-positive">
        <CheckCircle2 className="size-6" aria-hidden />
      </div>

      <div className="space-y-1.5">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
          Your workspace is live
        </h2>
        <p className="mx-auto max-w-md text-[13.5px] leading-relaxed text-muted">
          Your branch, approval rules, and role permissions are active. Open your dashboard to start
          running operations.
        </p>
      </div>

      <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-bg/60 px-4 py-2.5 font-mono text-[11px] text-muted">
        <ShieldCheck className="size-3.5 text-positive" aria-hidden />
        <span>Tenant Isolation Active · Sandbox Role Preview Ready</span>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link
          href="/dashboard"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-6 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)]"
        >
          <LayoutDashboard className="size-4" aria-hidden />
          <span>Open Executive Dashboard</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
