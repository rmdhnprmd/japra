"use client";

import { PosThemeToggle } from "@/components/pos/theme/PosThemeToggle";
import { PosAuthBackdrop } from "./PosAuthBackdrop";
import Link from "next/link";
import type { ReactNode } from "react";

export function PosAuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-svh flex-col bg-bg text-ink">
      <div className="pos-warm-glow" aria-hidden="true" />
      <PosAuthBackdrop />
      <header className="relative z-10 flex items-center justify-between px-4 py-4 sm:px-8">
        <Link
          href="/pos/register"
          prefetch={false}
          className="inline-flex items-center gap-2.5 text-sm font-bold tracking-tight text-ink"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-contrast font-display text-xs font-extrabold tracking-tight text-contrast-ink shadow-sm">
            JP
          </span>
          <div className="leading-tight">
            <span className="block font-display text-sm font-bold">JapraPOS</span>
            <span className="block font-mono text-[10px] font-medium uppercase tracking-wider text-muted">
              Terminal Kasir
            </span>
          </div>
        </Link>

        <PosThemeToggle />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2">
        {children}
      </main>
    </div>
  );
}
