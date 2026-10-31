import * as React from "react";
import Link from "next/link";
import { Zap, CheckCircle2, ChevronRight } from "lucide-react";
import { Reveal } from "./reveal";
import { SpotlightCard } from "./spotlight-card";
import { CORE_MODULES } from "./constants";

export function ModulesSection() {
  return (
    <section
      id="modules"
      className="relative z-10 py-16 md:py-28 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        <Reveal className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-indigo-400">
            <Zap className="w-4 h-4 text-emerald-400" />
            <span>Unified Enterprise Suite</span>
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            Six Mission-Critical Modules. One Shared Source of Truth.
          </h2>
          <p className="text-sm sm:text-base text-zinc-300">
            Every module is natively engineered on the same transactional data bus—no fragile third-party
            plugins, no CSV imports, and no synchronization delays.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {CORE_MODULES.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <Reveal key={mod.code} delay={idx * 80}>
                <SpotlightCard className="h-full rounded-2xl lp-glass p-5 sm:p-7 flex flex-col justify-between transition-all hover:-translate-y-1 hover:border-white/25">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-11 h-11 rounded-xl bg-gradient-to-br border flex items-center justify-center ${mod.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {mod.code}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {mod.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {mod.desc}
                    </p>
                  </div>

                  <div className="pt-6 mt-6 border-t border-white/10 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {mod.metric}
                    </span>
                    <Link
                      href={mod.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-200 hover:text-white transition-colors"
                    >
                      Inspect
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

