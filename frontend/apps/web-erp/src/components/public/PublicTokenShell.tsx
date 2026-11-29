import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { LogoMark } from "@/components/landing/primitives/primitives";

interface PublicTokenShellProps {
  children: ReactNode;
  brandName?: string;
  securityNote?: string;
}

/**
 * Centered ambient shell for public single-use token verification and oversight pages.
 */
export function PublicTokenShell({
  children,
  brandName = "JapraERP",
  securityNote = "256-bit encrypted link · Single-use · Auto-expiring",
}: PublicTokenShellProps) {
  return (
    <main className="erp-theme relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-bg px-4 py-16 text-ink">
      {/* ── Ambient background ── */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ backgroundImage: "var(--erp-hero-gradient)" }}
      />
      {/* Radial glow behind card */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-[160px]"
        style={{ background: "radial-gradient(circle, var(--accent) 0%, transparent 70%)" }}
      />
      {/* Subtle dot-grid pattern */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.035]"
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--muted) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* ── Branding header ── */}
      <div className="mb-8 flex items-center gap-2.5 text-muted">
        <LogoMark className="size-7 rounded-[7px]" />
        <span className="font-display text-sm font-medium tracking-wide">{brandName}</span>
      </div>

      {/* ── Main card ── */}
      {children}

      {/* ── Security footer ── */}
      <footer className="mt-10 flex flex-col items-center gap-2 text-center text-[11px] text-muted/60">
        <div className="flex items-center gap-1.5">
          <Lock className="size-3.5" aria-hidden />
          <span>{securityNote}</span>
        </div>
        <p>&copy; {new Date().getFullYear()} PT Japra Solusi Teknologi</p>
      </footer>
    </main>
  );
}
