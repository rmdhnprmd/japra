import * as React from "react";
import Link from "next/link";
import { TrendingUp, ArrowRight } from "lucide-react";
import { Reveal } from "./reveal";

export function CtaSection() {
  return (
    <section className="relative z-10 py-16 md:py-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative rounded-3xl lp-glass lp-border-glow p-5 sm:p-14 overflow-hidden">
            <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-indigo-500/25 blur-3xl pointer-events-none" />
            <div className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-3.5 sm:space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-mono text-emerald-300">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>DEPLOY YOUR TENANT IN SECONDS</span>
                </div>
                <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
                  Ready to Upgrade Your Enterprise Operating System?
                </h2>
                <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
                  Experience PT Japra Solusi Teknologi&apos;s live multi-tenant environment. Sign in to
                  your organization portal or launch the interactive executive dashboard right now.
                </p>
              </div>

              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 justify-end">
                <Link
                  href="/login"
                  className="lp-shine inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-emerald-500 text-white text-sm font-bold shadow-[0_0_35px_rgba(99,102,241,0.5)] hover:opacity-95 transition-all"
                >
                  Sign In to Tenant Portal
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl lp-glass text-white text-sm font-semibold hover:border-white/30 transition-colors"
                >
                  Launch Live Executive Demo
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

