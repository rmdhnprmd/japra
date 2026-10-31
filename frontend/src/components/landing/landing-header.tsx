"use client";

import * as React from "react";
import Link from "next/link";
import { Blocks, ArrowRight, Menu, X, Sparkles } from "lucide-react";

export function LandingHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  // Close mobile menu when screen size expands to desktop
  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#05060a]/90 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 group touch-manipulation" onClick={closeMenu}>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 p-[1px] shadow-[0_0_25px_rgba(99,102,241,0.5)] transition-transform group-hover:scale-105">
            <div className="w-full h-full rounded-[11px] bg-[#070913] flex items-center justify-center">
              <Blocks className="w-4 h-4 text-indigo-300" />
            </div>
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-sm tracking-tight text-white leading-tight flex items-center gap-1.5">
              JAPRA
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                v1.6
              </span>
            </span>
            <span className="text-[10px] text-zinc-400 uppercase tracking-widest font-mono">
              Technologies
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-zinc-300">
          <a href="#explainer" className="hover:text-white transition-colors">
            Motion Explainer
          </a>
          <a href="#about" className="hover:text-white transition-colors">
            Company Profile
          </a>
          <a href="#modules" className="hover:text-white transition-colors">
            Core Suite
          </a>
          <a href="#architecture" className="hover:text-white transition-colors">
            System Architecture
          </a>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="text-xs font-semibold px-3 py-2 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] transition-colors text-zinc-200 touch-manipulation"
          >
            Sign In
          </Link>
          <Link
            href="/dashboard"
            className="lp-shine hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-500 to-emerald-500 text-white hover:opacity-95 transition-all shadow-[0_0_25px_rgba(99,102,241,0.4)] touch-manipulation"
          >
            Launch Live ERP
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          {/* Mobile Menu Hamburger Button — 44x44px touch target with instant touch response */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden min-w-[44px] min-h-[44px] p-2.5 rounded-lg border border-white/15 bg-white/[0.05] active:bg-white/[0.12] text-zinc-200 hover:text-white transition-all cursor-pointer flex items-center justify-center touch-manipulation active:scale-95"
          >
            {mobileMenuOpen ? <X className="w-5 h-5 text-indigo-400" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-white/10 bg-[#070913]/98 backdrop-blur-2xl px-5 pt-3 pb-6 space-y-4 shadow-2xl relative z-50">
          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 uppercase tracking-widest px-1 pb-1 border-b border-white/5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Navigation Sections</span>
          </div>

          <nav className="flex flex-col space-y-1 text-sm font-medium">
            <a
              href="#explainer"
              onClick={closeMenu}
              className="px-3 py-2.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors flex items-center justify-between touch-manipulation"
            >
              <span>Motion Explainer</span>
              <span className="text-[10px] font-mono text-emerald-400">01</span>
            </a>
            <a
              href="#about"
              onClick={closeMenu}
              className="px-3 py-2.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors flex items-center justify-between touch-manipulation"
            >
              <span>Company Profile</span>
              <span className="text-[10px] font-mono text-indigo-400">02</span>
            </a>
            <a
              href="#modules"
              onClick={closeMenu}
              className="px-3 py-2.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors flex items-center justify-between touch-manipulation"
            >
              <span>Core Suite</span>
              <span className="text-[10px] font-mono text-amber-400">03</span>
            </a>
            <a
              href="#architecture"
              onClick={closeMenu}
              className="px-3 py-2.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors flex items-center justify-between touch-manipulation"
            >
              <span>System Architecture</span>
              <span className="text-[10px] font-mono text-rose-400">04</span>
            </a>
          </nav>

          <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
            <Link
              href="/dashboard"
              onClick={closeMenu}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-emerald-500 text-white text-xs font-bold shadow-[0_0_25px_rgba(99,102,241,0.4)] touch-manipulation active:scale-[0.98]"
            >
              Launch Live ERP Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

