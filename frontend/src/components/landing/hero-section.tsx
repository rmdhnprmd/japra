import * as React from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { CountUp } from "@/components/landing/count-up";
import { HeroMotionGraphic } from "@/components/landing/hero-motion-graphic";

export function HeroSection() {
  return (
    <section className="relative z-10 pt-14 pb-20 md:pt-20 md:pb-28 border-b border-white/10">
      <div className="absolute inset-0 lp-grid-bg pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-4xl mx-auto space-y-6">
          {/* Live Status Pill */}
          <div className="lp-rise inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-full lp-glass text-xs font-mono text-zinc-200 max-w-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 lp-blink shrink-0" />
            <span className="hidden sm:inline">
              PT JAPRA SOLUSI TEKNOLOGI • ENTERPRISE CLOUD ECOSYSTEM
            </span>
            <span className="sm:hidden text-[11px] truncate">
              PT JAPRA • CLOUD ERP & POS
            </span>
            <span className="hidden md:inline text-indigo-300 font-semibold">
              • ISO-Grade Ledger
            </span>
          </div>

          {/* Hero Display Title */}
          <h1
            className="lp-rise text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.12] sm:leading-[1.08] break-words"
            style={{ "--lp-delay": "100ms" } as React.CSSProperties}
          >
            Orchestrate Your Entire Enterprise at{" "}
            <span className="lp-gradient-text">Sub-Second Velocity.</span>
          </h1>

          {/* Subtitle */}
          <p
            className="lp-rise text-sm sm:text-lg text-zinc-300 max-w-3xl mx-auto leading-relaxed"
            style={{ "--lp-delay": "200ms" } as React.CSSProperties}
          >
            Japra unifies high-frequency Point of Sale, multi-warehouse inventory,
            autonomous double-entry accounting, and executive business intelligence
            inside one cryptographically isolated multi-tenant cloud platform.
          </p>

          {/* Primary CTAs */}
          <div
            className="lp-rise pt-2 flex flex-col sm:flex-row items-center justify-center gap-3.5"
            style={{ "--lp-delay": "300ms" } as React.CSSProperties}
          >
            <Link
              href="/dashboard"
              className="lp-shine w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-emerald-500 text-white text-xs sm:text-sm font-bold shadow-[0_0_35px_rgba(99,102,241,0.45)] hover:scale-[1.02] transition-transform"
            >
              Explore Interactive ERP Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl lp-glass text-white text-xs sm:text-sm font-semibold hover:border-white/30 transition-colors"
            >
              Access Tenant Portal
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </Link>
            <a
              href="#explainer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-xs sm:text-sm font-mono text-indigo-300 hover:text-white transition-colors"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Watch Motion Explainer
            </a>
          </div>
        </div>

        {/* Interactive Hero Motion Graphic */}
        <div
          className="lp-rise"
          style={{ "--lp-delay": "420ms" } as React.CSSProperties}
        >
          <HeroMotionGraphic />
        </div>

        {/* Animated Telemetry Counter Bar */}
        <Reveal className="pt-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-3.5 sm:p-5 rounded-2xl lp-glass space-y-1">
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold font-mono text-white">
                <CountUp to={99.98} decimals={2} suffix="%" />
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-emerald-300 truncate">
                Cloud Uptime SLA
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 line-clamp-2">
                Multi-zone active-active failover
              </p>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl lp-glass space-y-1">
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold font-mono text-white">
                <CountUp to={8.4} decimals={1} prefix="< " suffix=" ms" />
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-indigo-300 truncate">
                POS-to-Ledger Commit
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 line-clamp-2">
                Deterministic idempotent execution
              </p>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl lp-glass space-y-1">
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold font-mono text-white">
                <CountUp to={100} decimals={0} suffix="%" />
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-amber-300 truncate">
                Balance Precision
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 line-clamp-2">
                Zero un-reconciled journal drift
              </p>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl lp-glass space-y-1">
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold font-mono text-white">
                <CountUp to={256} decimals={0} prefix="AES-" />
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-rose-300 truncate">
                Tenant RLS Isolation
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 line-clamp-2">
                Cryptographic tenant scoping
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

