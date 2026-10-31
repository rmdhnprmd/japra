import * as React from "react";
import Link from "next/link";
import { Blocks, LogIn, BarChart3, BookOpen, ArrowUpRight } from "lucide-react";

export function LandingFooter() {
  return (
    <footer className="relative z-10 mt-auto border-t border-white/10 bg-black/70 backdrop-blur-md py-8 sm:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
        {/* Brand identity */}
        <div className="flex items-center gap-3 shrink-0 order-1 md:order-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center text-white shrink-0 shadow-[0_0_20px_rgba(99,102,241,0.35)]">
            <Blocks className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center justify-center md:justify-start gap-2">
              <span className="font-bold text-sm tracking-tight text-white block">
                JAPRA TECHNOLOGIES
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                v1.6
              </span>
            </div>
            <span className="text-[11px] text-zinc-400 font-mono">
              PT Japra Solusi Teknologi • Cloud ERP & POS
            </span>
          </div>
        </div>

        {/* Legal & status copyright notice */}
        <p className="text-xs text-zinc-400 font-mono max-w-sm sm:max-w-none text-center order-3 md:order-2">
          © 2026 PT Japra Solusi Teknologi. All rights reserved. Engineered with precision.
        </p>

        {/* Fast Access System Links (Segmented Glass Control) */}
        <nav
          aria-label="Portal and module quick access"
          className="w-full max-w-sm sm:max-w-none sm:w-auto p-1.5 sm:p-1 rounded-2xl sm:rounded-xl bg-white/[0.03] border border-white/10 shadow-[0_4px_24px_rgba(0,0,0,0.5)] backdrop-blur-md order-2 md:order-3"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1 sm:gap-1.5">
            <Link
              href="/login"
              className="group flex items-center justify-between sm:justify-start gap-2 px-3.5 py-2.5 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] active:bg-white/[0.12] transition-all touch-manipulation"
            >
              <div className="flex items-center gap-2">
                <LogIn className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
                <span>Login Portal</span>
              </div>
              <ArrowUpRight className="w-3 h-3 text-zinc-500 group-hover:text-indigo-300 transition-colors sm:hidden" />
            </Link>

            <span className="hidden sm:block w-px h-3.5 bg-white/10 shrink-0" aria-hidden="true" />

            <Link
              href="/dashboard"
              className="group flex items-center justify-between sm:justify-start gap-2 px-3.5 py-2.5 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] active:bg-white/[0.12] transition-all touch-manipulation"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
                <span>Executive BI</span>
              </div>
              <ArrowUpRight className="w-3 h-3 text-zinc-500 group-hover:text-emerald-300 transition-colors sm:hidden" />
            </Link>

            <span className="hidden sm:block w-px h-3.5 bg-white/10 shrink-0" aria-hidden="true" />

            <Link
              href="/finance"
              className="group flex items-center justify-between sm:justify-start gap-2 px-3.5 py-2.5 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] active:bg-white/[0.12] transition-all touch-manipulation"
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
                <span>General Ledger</span>
              </div>
              <ArrowUpRight className="w-3 h-3 text-zinc-500 group-hover:text-cyan-300 transition-colors" />
            </Link>
          </div>
        </nav>
      </div>
    </footer>
  );
}

