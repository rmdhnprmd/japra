"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/landing/primitives/primitives";

export function OnboardingTopBar() {
  return (
    <header className="relative flex items-center justify-between gap-3">
      <Link
        href="/"
        className="inline-flex min-h-10 items-center gap-2.5 rounded-lg focus-visible:outline-2"
        aria-label="Back to JapraERP home"
      >
        <LogoMark className="size-7 rounded-[7px]" />
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">
          JapraERP
        </span>
      </Link>

      <div className="flex items-center gap-2">
        <span className="rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-[11px] text-muted">
          app.japra.com/onboarding
        </span>
        <Link
          href="/dashboard"
          className="hidden min-h-9 items-center rounded-lg px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink sm:inline-flex"
        >
          Dashboard
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          Sign in
        </Link>
      </div>
    </header>
  );
}

export function OnboardingFooter() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-muted">
      <span>© 2026 PT Japra Solusi Teknologi</span>
      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
        <Lock className="size-3 text-accent" aria-hidden />
        <span>Auto-saved · Referrer-Policy: no-referrer</span>
      </span>
    </footer>
  );
}
