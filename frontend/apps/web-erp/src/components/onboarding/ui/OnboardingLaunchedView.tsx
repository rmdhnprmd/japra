"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export function OnboardingLaunchedView() {
  return (
    <div className="space-y-4 py-6 text-center">
      <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
      <h2 className="font-display text-2xl font-semibold text-ink">
        JapraERP Workspace Launched
      </h2>
      <p className="mx-auto max-w-md text-sm text-muted">
        Onboarding selesai (`onboarding_completed_at` tercatat). Workspace Anda siap digunakan di portal ERP.
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <Link
          href="/dashboard"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-sm font-semibold text-[var(--cta-ink)]"
        >
          <span>Go to Workspace</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

