"use client";

import * as React from "react";
import {
  ScanLine,
  Boxes,
  BookOpenCheck,
  TrendingUp,
  Play,
  Pause,
  CheckCircle2,
  ArrowRight,
  Sparkles,
} from "lucide-react";

const STORY_STEPS = [
  {
    step: "01",
    badge: "POINT OF SALE ENGINE",
    title: "Sub-10ms Barcode Scan & Idempotent Checkout",
    desc: "A cashier scans an item or taps checkout. Japra generates a deterministic idempotency token, preventing duplicate charges even on unstable retail networks.",
    latency: "4.2 ms",
    icon: ScanLine,
    accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    step: "02",
    badge: "MULTI-WAREHOUSE INVENTORY",
    title: "Atomic Stock Deduction & FIFO Costing",
    desc: "Before the receipt prints, warehouse stock is atomically decremented across active branch locations and Cost of Goods Sold (COGS) is calculated in real time.",
    latency: "6.8 ms",
    icon: Boxes,
    accent: "text-sky-400 border-sky-500/30 bg-sky-500/10",
  },
  {
    step: "03",
    badge: "DOUBLE-ENTRY GENERAL LEDGER",
    title: "Automated Balanced Journal Posting",
    desc: "Zero manual bookkeeping. Revenue, VAT/Tax liabilities, Cash/QRIS receivables, and Inventory COGS are posted into an immutable double-entry ledger where Debit strictly equals Credit.",
    latency: "8.1 ms",
    icon: BookOpenCheck,
    accent: "text-indigo-400 border-indigo-500/30 bg-indigo-500/10",
  },
  {
    step: "04",
    badge: "EXECUTIVE BUSINESS INTELLIGENCE",
    title: "Instant Executive P&L & Cashflow Stream",
    desc: "Decision makers don't wait for month-end closing. Gross margin, branch rankings, and anomaly alerts update live on the executive command center.",
    latency: "11.4 ms",
    icon: TrendingUp,
    accent: "text-amber-400 border-amber-500/30 bg-amber-500/10",
  },
];

export function MotionExplainer() {
  const [active, setActive] = React.useState(0);
  const [playing, setPlaying] = React.useState(true);

  React.useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % STORY_STEPS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <div className="space-y-8">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs font-mono text-indigo-300">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>INTERACTIVE MOTION EXPLAINER — ANATOMY OF A SINGLE TRANSACTION</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg lp-glass text-xs font-mono text-zinc-200 hover:border-white/30 transition-colors cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                Auto-Play: ON
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                Auto-Play: PAUSED
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Column: Step Selector */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          {STORY_STEPS.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = idx === active;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  setActive(idx);
                  setPlaying(false);
                }}
                className={`text-left p-3.5 sm:p-5 rounded-2xl transition-all duration-300 relative overflow-hidden cursor-pointer border touch-manipulation ${
                  isSelected
                    ? "bg-white/[0.08] border-indigo-400/50 shadow-[0_0_30px_rgba(99,102,241,0.18)]"
                    : "bg-white/[0.02] border-white/10 hover:bg-white/[0.05]"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block">
                        STEP {item.step} • {item.badge}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-white mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-mono px-2 py-0.5 rounded bg-white/10 text-emerald-300 shrink-0">
                    {item.latency}
                  </span>
                </div>

                {isSelected && (
                  <p className="text-xs text-zinc-300 leading-relaxed mt-2.5 pl-2 sm:pl-11">
                    {item.desc}
                  </p>
                )}

                {/* Progress bar at bottom of active step */}
                {isSelected && playing && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white/10 overflow-hidden">
                    <div
                      key={`${active}-${playing}`}
                      className="h-full bg-gradient-to-r from-indigo-400 via-emerald-400 to-amber-400 lp-progress"
                      style={{ "--lp-duration": "4500ms" } as React.CSSProperties}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Right Column: Live Animated Stage Canvas */}
        <div className="lg:col-span-7 rounded-2xl lp-glass lp-border-glow p-4 sm:p-8 flex flex-col justify-between relative overflow-hidden min-h-[360px] sm:min-h-[420px]">
          {/* Stage Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/10 pb-3 sm:pb-4 gap-1.5 sm:gap-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 lp-blink shrink-0" />
              <span className="text-xs font-mono text-zinc-300 truncate">
                STAGE {STORY_STEPS[active].step} / 04 — {STORY_STEPS[active].badge}
              </span>
            </div>
            <span className="text-xs font-mono text-indigo-300 shrink-0">
              TX_ID: #JPR-2026-0994
            </span>
          </div>

          {/* Animated Scene Body */}
          <div className="my-auto py-5 sm:py-6">
            {active === 0 && (
              <div key="scene-0" className="space-y-4 sm:space-y-5 lp-pop">
                <div className="relative rounded-xl border border-emerald-500/30 bg-black/50 p-4 sm:p-5 overflow-hidden">
                  {/* Laser Scan Line */}
                  <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] lp-scan pointer-events-none" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-0">
                    <div>
                      <span className="text-[10px] font-mono text-emerald-400 uppercase">
                        BARCODE STREAM DETECTED
                      </span>
                      <div className="text-base sm:text-lg font-bold text-white mt-0.5">
                        Industrial Espresso Machine Pro X2
                      </div>
                      <div className="text-[11px] sm:text-xs font-mono text-zinc-400">
                        SKU: JPR-ESP-0092 • Jakarta Flagship
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[11px] sm:text-xs text-zinc-400 block">Unit Price</span>
                      <span className="text-lg sm:text-xl font-extrabold font-mono text-emerald-400">
                        $1,250.00
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs font-mono">
                  <div className="p-3 sm:p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-zinc-400 block text-[10px]">IDEMPOTENCY KEY</span>
                    <span className="text-white font-semibold mt-1 block truncate">
                      idem_89f4c2a1b0
                    </span>
                  </div>
                  <div className="p-3 sm:p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-zinc-400 block text-[10px]">PAYMENT RAIL</span>
                    <span className="text-emerald-300 font-semibold mt-1 block">
                      QRIS / Instant Card
                    </span>
                  </div>
                  <div className="p-3 sm:p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <span className="text-zinc-400 block text-[10px]">DUPLICATE GUARD</span>
                    <span className="text-indigo-300 font-semibold mt-1 block">
                      LOCKED (0 Retries)
                    </span>
                  </div>
                </div>
              </div>
            )}

            {active === 1 && (
              <div key="scene-1" className="space-y-4 lp-pop">
                <div className="text-xs font-mono text-sky-300 uppercase tracking-wider">
                  Multi-Branch Stock Reservation & FIFO Layer Valuation
                </div>
                <div className="space-y-2.5 sm:space-y-3">
                  {[
                    {
                      wh: "WH-01 • Jakarta Central Hub",
                      before: 42,
                      after: 41,
                      status: "1 UNIT DEDUCTED",
                      pct: "78%",
                    },
                    {
                      wh: "WH-02 • Surabaya Distribution",
                      before: 19,
                      after: 19,
                      status: "STANDBY",
                      pct: "54%",
                    },
                    {
                      wh: "WH-03 • Bandung Retail Vault",
                      before: 31,
                      after: 31,
                      status: "STANDBY",
                      pct: "66%",
                    },
                  ].map((w, i) => (
                    <div
                      key={w.wh}
                      className="p-3.5 sm:p-4 rounded-xl bg-black/50 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                    >
                      <div className="space-y-1 flex-1 w-full">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white text-[11px] sm:text-xs">{w.wh}</span>
                          <span className="font-mono text-sky-400 text-[10px] sm:text-xs">{w.status}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                            style={{ width: w.pct }}
                          />
                        </div>
                      </div>
                      <div className="text-left sm:text-right font-mono shrink-0">
                        <span className="text-xs text-zinc-400 line-through mr-1.5">
                          {i === 0 ? w.before : ""}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-white">
                          {w.after} SKU
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs font-mono">
                  <span className="text-sky-200">FIFO Cost Batch #B-2026-04 Assigned</span>
                  <span className="text-emerald-300 font-bold">COGS: $780.00</span>
                </div>
              </div>
            )}

            {active === 2 && (
              <div key="scene-2" className="space-y-4 lp-pop">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-0 text-xs font-mono">
                  <span className="text-indigo-300 uppercase">
                    Automated Double-Entry Journal #GL-2026-88210
                  </span>
                  <span className="w-fit px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] sm:text-xs">
                    DEBIT = CREDIT VERIFIED
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/50 text-xs font-mono">
                  <div className="min-w-[420px]">
                    <div className="grid grid-cols-12 bg-white/5 px-4 py-2.5 text-zinc-400 border-b border-white/10 text-[11px]">
                      <div className="col-span-6">ACCOUNT CODE & NAME</div>
                      <div className="col-span-3 text-right">DEBIT (DR)</div>
                      <div className="col-span-3 text-right">CREDIT (CR)</div>
                    </div>
                    {[
                      { acc: "1-10100 • Cash & Instant Settlement", dr: "$1,375.00", cr: "—" },
                      { acc: "4-10100 • Retail Sales Revenue", dr: "—", cr: "$1,250.00" },
                      { acc: "2-20400 • VAT Output Payable (10%)", dr: "—", cr: "$125.00" },
                      { acc: "5-10100 • Cost of Goods Sold (COGS)", dr: "$780.00", cr: "—" },
                      { acc: "1-10400 • Merchandise Inventory Asset", dr: "—", cr: "$780.00" },
                    ].map((row) => (
                      <div
                        key={row.acc}
                        className="grid grid-cols-12 px-4 py-2 border-b border-white/5 text-zinc-200"
                      >
                        <div className="col-span-6 truncate">{row.acc}</div>
                        <div className="col-span-3 text-right text-emerald-400">{row.dr}</div>
                        <div className="col-span-3 text-right text-indigo-300">{row.cr}</div>
                      </div>
                    ))}
                    <div className="grid grid-cols-12 px-4 py-2.5 bg-indigo-500/15 font-bold text-white">
                      <div className="col-span-6">TOTAL BALANCED LEDGER</div>
                      <div className="col-span-3 text-right text-emerald-300">$2,155.00</div>
                      <div className="col-span-3 text-right text-emerald-300">$2,155.00</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {active === 3 && (
              <div key="scene-3" className="space-y-4 sm:space-y-5 lp-pop">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="p-3.5 sm:p-4 rounded-xl bg-black/50 border border-white/10">
                    <span className="text-[10px] font-mono text-zinc-400 block">
                      NET REVENUE (TODAY)
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold font-mono text-white mt-1 block">
                      $48,920
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono text-emerald-400">
                      ▲ +18.4% vs yesterday
                    </span>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-xl bg-black/50 border border-white/10">
                    <span className="text-[10px] font-mono text-zinc-400 block">
                      GROSS MARGIN
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold font-mono text-amber-300 mt-1 block">
                      37.6%
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono text-zinc-400">
                      +$470.00 from TX
                    </span>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-xl bg-black/50 border border-white/10">
                    <span className="text-[10px] font-mono text-zinc-400 block">
                      ACTIVE TENANT NODES
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold font-mono text-indigo-300 mt-1 block">
                      12 / 12
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-mono text-emerald-400">
                      100% Synced
                    </span>
                  </div>
                </div>

                {/* Animated Bar Chart */}
                <div className="p-4 sm:p-5 rounded-xl bg-black/50 border border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-300 text-[11px] sm:text-xs">REAL-TIME HOURLY CASHFLOW VELOCITY</span>
                    <span className="text-emerald-400 text-[10px] sm:text-xs">● STREAMING</span>
                  </div>
                  <div className="h-28 sm:h-32 flex items-end gap-1.5 sm:gap-2 pt-2 sm:pt-4">
                    {[38, 52, 46, 68, 74, 62, 85, 92, 78, 96, 88, 100].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 h-full flex items-end"
                      >
                        <div
                          style={
                            {
                              height: `${h}%`,
                              "--lp-delay": `${i * 60}ms`,
                            } as React.CSSProperties
                          }
                          className={`w-full rounded-t-sm sm:rounded-t-md lp-bar ${
                            i === 11
                              ? "bg-gradient-to-t from-emerald-500 to-amber-300 shadow-[0_0_15px_rgba(52,211,153,0.6)]"
                              : "bg-gradient-to-t from-indigo-600/60 to-indigo-400/90"
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Stage Footer */}
          <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs font-mono text-zinc-400">
            <span className="flex items-center gap-1.5 text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              End-to-End Pipeline Execution: 30.5 ms total
            </span>
            <button
              type="button"
              onClick={() => setActive((prev) => (prev + 1) % STORY_STEPS.length)}
              className="inline-flex items-center gap-1 text-indigo-300 hover:text-white transition-colors cursor-pointer"
            >
              Next Stage
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

