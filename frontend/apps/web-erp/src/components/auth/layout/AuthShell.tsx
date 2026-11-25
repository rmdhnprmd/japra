import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/landing/primitives/primitives";
import { AuthHelpMenu } from "./AuthHelpMenu";

interface AuthShellProps {
  showBackToSignIn: boolean;
  onBackToSignIn?: () => void;
  domainLabel?: string;
  headerRight?: ReactNode;
  footerRight?: ReactNode;
  showcase: ReactNode;
  children: ReactNode;
}

export function AuthShell({
  showBackToSignIn,
  onBackToSignIn,
  domainLabel = "app.japra.com",
  headerRight,
  footerRight,
  showcase,
  children,
}: AuthShellProps) {
  return (
    <div className="min-h-svh bg-bg p-0 text-ink lg:grid lg:h-svh lg:grid-cols-2 lg:gap-4 lg:overflow-hidden lg:p-4">
      {/* Left auth form column */}
      <div className="flex min-h-svh flex-col justify-between px-5 py-5 sm:px-8 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:px-8 lg:py-4 lg:[scrollbar-gutter:stable]">
        {/* Top bar */}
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
              {domainLabel}
            </span>

            {headerRight !== undefined ? (
              headerRight
            ) : showBackToSignIn && onBackToSignIn ? (
              <button
                type="button"
                onClick={onBackToSignIn}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                <span>Back to sign in</span>
              </button>
            ) : (
              <AuthHelpMenu />
            )}
          </div>
        </header>

        {/* Centered form stack */}
        <main className="mx-auto flex w-full max-w-[392px] flex-1 flex-col justify-center py-8">
          {children}
        </main>

        {/* Bottom legal footer */}
        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-muted">
          <span>© 2026 PT Japra Solusi Teknologi</span>
          {footerRight}
        </footer>
      </div>

      {/* Right product showcase column */}
      {showcase}
    </div>
  );
}

