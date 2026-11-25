"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { TenantSignupSuccess } from "@/lib/auth/signupTypes";

export function SignupHandoffCard({ completed }: { completed: TenantSignupSuccess }) {
  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-tint-mint px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-3.5" aria-hidden />
          Trial Workspace Created
        </span>
        <span className="font-mono text-[10.5px] text-muted">TTL 60s handoff</span>
      </div>

      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink">
          Redirecting to Workspace Onboarding
        </h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Your 14-day free trial workspace is provisioned. Exchanging your one-time handoff ticket
          for an HttpOnly session cookie.
        </p>
      </div>

      <dl className="space-y-2 rounded-lg border border-line bg-bg/60 p-3.5 text-[12px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Tenant Admin</dt>
          <dd className="font-mono font-medium text-ink">{completed.user.email}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Workspace Slug</dt>
          <dd className="font-mono text-ink">{completed.tenant.slug}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Plan Intent</dt>
          <dd className="font-mono font-medium text-accent">
            {completed.tenant.selectedPlanIntent} · 14d Trial
          </dd>
        </div>
      </dl>

      <Link
        href={completed.redirectPath}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)]"
      >
        <span>Continue to Onboarding Wizard</span>
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
