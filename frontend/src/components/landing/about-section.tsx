import * as React from "react";
import Link from "next/link";
import { Building2, ArrowRight } from "lucide-react";
import { Reveal } from "./reveal";
import { COMPANY_TIMELINE } from "./constants";

export function AboutSection() {
  return (
    <section
      id="about"
      className="relative z-10 py-16 md:py-28 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Narrative */}
          <Reveal className="lg:col-span-6 space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-indigo-400">
              <Building2 className="w-4 h-4" />
              <span>Corporate Profile • PT Japra Solusi Teknologi</span>
            </div>

            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-tight">
              Engineered in Indonesia for High-Growth Modern Enterprises.
            </h2>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              PT Japra Solusi Teknologi was established with a singular mission: to democratize
              institutional-grade Enterprise Resource Planning. Growing businesses shouldn&apos;t have
              to choose between clunky legacy software and fragile spreadsheets.
            </p>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              We combine rigorous financial engineering—strict double-entry accounting, idempotent
              distributed transactions, and multi-branch inventory control—with a consumer-grade
              interface that cashiers, warehouse managers, and CFOs love using every day.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-2">
              <div className="p-3.5 sm:p-4 rounded-xl lp-glass space-y-1.5">
                <div className="text-xs font-mono text-emerald-400 uppercase">
                  OUR VISION
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  To become Southeast Asia&apos;s most trusted real-time operating backbone for
                  multi-branch retail, distribution, and enterprise commerce.
                </p>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl lp-glass space-y-1.5">
                <div className="text-xs font-mono text-indigo-300 uppercase">
                  OUR ENGINEERING MANIFESTO
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  Zero financial drift, zero cross-tenant data leakage, and sub-second responsiveness
                  across every desktop and mobile terminal.
                </p>
              </div>
            </div>
          </Reveal>

          {/* Right Evolution Timeline & Corporate Card */}
          <Reveal delay={150} className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl lp-glass lp-border-glow p-4 sm:p-8 space-y-5 sm:space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block">
                    CORPORATE DOSSIER
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    PT Japra Solusi Teknologi
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-mono">
                  EST. JAKARTA, ID
                </span>
              </div>

              {/* Timeline */}
              <div className="space-y-5 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-indigo-400 before:via-emerald-400 before:to-transparent">
                {COMPANY_TIMELINE.map((item) => (
                  <div key={item.year} className="pl-9 relative">
                    <span className="absolute left-1.5 top-1.5 w-3 h-3 rounded-full bg-indigo-500 border-2 border-[#05060a] shadow-[0_0_10px_#818cf8]" />
                    <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                      {item.year}
                    </span>
                    <h4 className="text-sm font-bold text-white mt-0.5">
                      {item.title}
                    </h4>
                    <p className="text-xs text-zinc-300 leading-relaxed mt-1">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              {/* Direct Portal CTA */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-500/15 via-emerald-500/10 to-transparent border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-white block">
                    Ready to inspect the live workspace?
                  </span>
                  <span className="text-[11px] text-zinc-300">
                    Switch tenants, post journals, or run POS simulations immediately.
                  </span>
                </div>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-300 hover:text-white shrink-0"
                >
                  Open Login Portal
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

