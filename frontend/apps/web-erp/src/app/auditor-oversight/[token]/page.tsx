import type { Metadata } from "next";
import { AuditorOversightCard } from "@/components/public/AuditorOversightCard";

export const metadata: Metadata = {
  title: "External Auditor Authorization",
  robots: { index: false, follow: false },
};

interface AuditorOversightPageProps {
  params: Promise<{ token: string }>;
}

export default async function AuditorOversightPage({ params }: AuditorOversightPageProps) {
  const { token } = await params;

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-bg px-4 py-16">
      {/* ── Ambient background ── */}
      {/* Radial glow behind card */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-[160px]"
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
        <svg
          width="28"
          height="28"
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden
          className="text-accent"
        >
          <rect width="28" height="28" rx="8" fill="currentColor" fillOpacity="0.15" />
          <text
            x="14"
            y="19"
            textAnchor="middle"
            fill="currentColor"
            fontSize="14"
            fontWeight="700"
            fontFamily="var(--font-display)"
          >
            J
          </text>
        </svg>
        <span className="font-display text-sm font-medium tracking-wide">JapraERP</span>
      </div>

      {/* ── Main card ── */}
      <AuditorOversightCard token={token} />

      {/* ── Security footer ── */}
      <footer className="mt-10 flex flex-col items-center gap-2 text-center text-[11px] text-muted/60">
        <div className="flex items-center gap-1.5">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>256-bit encrypted link · Single-use · Auto-expiring</span>
        </div>
        <p>&copy; {new Date().getFullYear()} PT Japra Solusi Teknologi</p>
      </footer>
    </main>
  );
}
