"use client";

import * as React from "react";
import {
  Blocks,
  ShoppingCart,
  Boxes,
  Receipt,
  BarChart3,
  Users,
  ShieldCheck,
  Activity,
  Zap,
  CheckCircle2,
} from "lucide-react";

const ORBIT_NODES = [
  {
    id: "pos",
    label: "POS Terminal",
    metric: "8.4ms Commit",
    sub: "Idempotent Checkout",
    icon: ShoppingCart,
    color: "from-emerald-500/20 to-emerald-500/5 border-emerald-500/30 text-emerald-400",
    dot: "bg-emerald-400",
    pos: "top-[8%] left-[6%] sm:left-[10%]",
    delay: "0ms",
    coord: { x: 160, y: 95 },
  },
  {
    id: "inventory",
    label: "Multi-Warehouse",
    metric: "-12 SKU Reserved",
    sub: "FIFO COGS Sync",
    icon: Boxes,
    color: "from-sky-500/20 to-sky-500/5 border-sky-500/30 text-sky-400",
    dot: "bg-sky-400",
    pos: "top-[8%] right-[6%] sm:right-[10%]",
    delay: "900ms",
    coord: { x: 640, y: 95 },
  },
  {
    id: "ledger",
    label: "Double-Entry GL",
    metric: "DR = CR Balanced",
    sub: "Zero-Drift Journal",
    icon: Receipt,
    color: "from-indigo-500/20 to-indigo-500/5 border-indigo-500/30 text-indigo-400",
    dot: "bg-indigo-400",
    pos: "top-[44%] left-[2%] sm:left-[4%]",
    delay: "1800ms",
    coord: { x: 110, y: 240 },
  },
  {
    id: "bi",
    label: "Executive BI",
    metric: "+24.8% Net Margin",
    sub: "Live P&L Stream",
    icon: BarChart3,
    color: "from-amber-500/20 to-amber-500/5 border-amber-500/30 text-amber-400",
    dot: "bg-amber-400",
    pos: "top-[44%] right-[2%] sm:right-[4%]",
    delay: "2700ms",
    coord: { x: 690, y: 240 },
  },
  {
    id: "hr",
    label: "HR & RBAC Policy",
    metric: "Zero-Trust Scope",
    sub: "Branch Attendance",
    icon: Users,
    color: "from-purple-500/20 to-purple-500/5 border-purple-500/30 text-purple-400",
    dot: "bg-purple-400",
    pos: "bottom-[8%] left-[8%] sm:left-[14%]",
    delay: "1400ms",
    coord: { x: 190, y: 385 },
  },
  {
    id: "tenant",
    label: "Tenant Isolation",
    metric: "RLS Enforced",
    sub: "AES-256 Encrypted",
    icon: ShieldCheck,
    color: "from-rose-500/20 to-rose-500/5 border-rose-500/30 text-rose-400",
    dot: "bg-rose-400",
    pos: "bottom-[8%] right-[8%] sm:right-[14%]",
    delay: "2200ms",
    coord: { x: 610, y: 385 },
  },
];

const LIVE_TICKER = [
  { id: "TX-9941", event: "POS Checkout #JKT-04 → Journal #GL-88210", latency: "6.2ms", status: "COMMITTED" },
  { id: "TX-9942", event: "Warehouse Transfer WH-SBY → WH-BDG (48 Units)", latency: "9.1ms", status: "SYNCED" },
  { id: "TX-9943", event: "Auto-Reconcile Invoice #INV-2026-819 ($14,200.00)", latency: "5.4ms", status: "BALANCED" },
  { id: "TX-9944", event: "Executive P&L Snapshot Materialized across 12 Branches", latency: "11.0ms", status: "LIVE" },
];

export function HeroMotionGraphic() {
  const [tickIdx, setTickIdx] = React.useState(0);
  const [activeNode, setActiveNode] = React.useState(0);

  React.useEffect(() => {
    const t1 = setInterval(() => {
      setTickIdx((prev) => (prev + 1) % LIVE_TICKER.length);
    }, 2800);
    const t2 = setInterval(() => {
      setActiveNode((prev) => (prev + 1) % ORBIT_NODES.length);
    }, 1800);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);

  const currentTick = LIVE_TICKER[tickIdx];

  return (
    <div className="relative w-full max-w-5xl mx-auto">
      {/* Outer Ambient Glow */}
      <div className="absolute -inset-4 bg-gradient-to-r from-indigo-500/20 via-emerald-500/15 to-amber-500/20 rounded-3xl blur-3xl opacity-60 pointer-events-none" />

      <div className="relative rounded-2xl lp-glass lp-border-glow overflow-hidden shadow-2xl">
        {/* Top Window Chrome */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-white/10 bg-black/40">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            <span className="ml-2 text-[11px] font-mono text-zinc-400 hidden sm:inline">
              japra-core://nexus-telemetry-engine.v1.6
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 lp-blink" />
              REAL-TIME EVENT BUS
            </div>
            <span className="text-[11px] font-mono text-zinc-400 hidden md:inline">
              99.98% SLA
            </span>
          </div>
        </div>

        {/* Interactive Motion Stage */}
        <div className="relative h-auto sm:h-[480px] w-full overflow-hidden bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.14)_0%,transparent_70%)]">
          {/* DESKTOP STAGE (sm and up) — Full Orbital Radar Matrix */}
          <div className="hidden sm:block absolute inset-0">
            {/* SVG Vector Data Streams */}
            <svg
              viewBox="0 0 800 480"
              className="absolute inset-0 w-full h-full pointer-events-none"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="lpLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#818cf8" stopOpacity="0.15" />
                  <stop offset="50%" stopColor="#34d399" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.15" />
                </linearGradient>
                <radialGradient id="lpCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Concentric radar rings */}
              <circle
                cx="400"
                cy="240"
                r="95"
                fill="none"
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="4 6"
              />
              <circle
                cx="400"
                cy="240"
                r="165"
                fill="none"
                stroke="rgba(255,255,255,0.05)"
              />
              <circle
                cx="400"
                cy="240"
                r="235"
                fill="none"
                stroke="rgba(255,255,255,0.04)"
                strokeDasharray="2 8"
              />

              {/* Animated connection paths from center (400,240) to each node */}
              {ORBIT_NODES.map((node, i) => {
                const isHot = i === activeNode;
                return (
                  <g key={node.id}>
                    <line
                      x1="400"
                      y1="240"
                      x2={node.coord.x}
                      y2={node.coord.y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="400"
                      y1="240"
                      x2={node.coord.x}
                      y2={node.coord.y}
                      stroke="url(#lpLineGrad)"
                      strokeWidth={isHot ? "2.8" : "1.6"}
                      className="lp-dash"
                      opacity={isHot ? 1 : 0.45}
                    />
                  </g>
                );
              })}

              <circle cx="400" cy="240" r="78" fill="url(#lpCoreGlow)" />
            </svg>

            {/* Rotating Orbital Ring */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-72 h-72 rounded-full border border-indigo-400/20 lp-spin-slow flex items-center justify-between p-2">
                <span className="w-2 h-2 rounded-full bg-indigo-400 shadow-[0_0_12px_#818cf8]" />
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" />
              </div>
            </div>

            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-96 h-96 rounded-full border border-dashed border-white/10 lp-spin-rev" />
            </div>

            {/* Central Japra Neural Core (Desktop) */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative group cursor-pointer">
                <span className="absolute -inset-6 rounded-full bg-indigo-500/20 lp-ping pointer-events-none" />
                <div className="relative w-32 h-32 rounded-3xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 p-[1.5px] shadow-[0_0_50px_rgba(99,102,241,0.55)]">
                  <div className="w-full h-full rounded-[22px] bg-[#070913] flex flex-col items-center justify-center gap-1.5 px-2 text-center">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/30 to-emerald-500/30 border border-white/15 flex items-center justify-center text-white">
                      <Blocks className="w-5 h-5 text-indigo-300" />
                    </div>
                    <span className="text-[11px] font-extrabold tracking-wider text-white uppercase">
                      JAPRA CORE
                    </span>
                    <span className="text-[9px] font-mono text-emerald-400 flex items-center gap-1">
                      <Zap className="w-2.5 h-2.5" /> ACID ENGINE
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Module Nodes (Desktop) */}
            {ORBIT_NODES.map((node, index) => {
              const Icon = node.icon;
              const isHot = index === activeNode;
              return (
                <div
                  key={node.id}
                  onMouseEnter={() => setActiveNode(index)}
                  style={{ "--lp-delay": node.delay } as React.CSSProperties}
                  className={`absolute ${node.pos} lp-float transition-all duration-300 cursor-pointer ${
                    isHot ? "scale-105 z-20" : "opacity-90 hover:opacity-100"
                  }`}
                >
                  <div
                    className={`rounded-xl bg-gradient-to-br ${node.color} border backdrop-blur-md px-4 py-3 shadow-lg min-w-[185px]`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-bold text-white tracking-tight">
                          {node.label}
                        </span>
                      </div>
                      <span
                        className={`w-2 h-2 rounded-full ${node.dot} ${
                          isHot ? "animate-ping" : ""
                        }`}
                      />
                    </div>
                    <div className="text-[11px] font-mono font-semibold text-white/95">
                      {node.metric}
                    </div>
                    <div className="text-[10px] text-zinc-400 flex items-center justify-between mt-0.5">
                      <span>{node.sub}</span>
                      {isHot && (
                        <span className="text-[9px] font-mono text-emerald-300 uppercase">
                          ● SYNC
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* MOBILE STAGE (< sm) — Optimized High-Density Layout with zero overlapping */}
          <div className="sm:hidden px-4 py-6 space-y-5">
            {/* Mobile Japra Core */}
            <div className="flex items-center justify-center">
              <div className="relative group">
                <span className="absolute -inset-4 rounded-full bg-indigo-500/20 lp-ping pointer-events-none" />
                <div className="relative w-24 h-24 rounded-2xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 p-[1.5px] shadow-[0_0_35px_rgba(99,102,241,0.5)]">
                  <div className="w-full h-full rounded-[14px] bg-[#070913] flex flex-col items-center justify-center gap-1 px-2 text-center">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-white">
                      <Blocks className="w-4 h-4 text-indigo-300" />
                    </div>
                    <span className="text-[10px] font-extrabold tracking-wider text-white uppercase">
                      JAPRA CORE
                    </span>
                    <span className="text-[8px] font-mono text-emerald-400 flex items-center gap-0.5">
                      <Zap className="w-2 h-2" /> ACID ENGINE
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Active Node Spotlight Card */}
            {(() => {
              const activeItem = ORBIT_NODES[activeNode];
              const Icon = activeItem.icon;
              return (
                <div
                  key={activeItem.id}
                  className={`rounded-xl bg-gradient-to-br ${activeItem.color} border backdrop-blur-md p-4 shadow-xl lp-pop`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-black/40 border border-white/10">
                        <Icon className="w-4 h-4 shrink-0" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white tracking-tight block">
                          {activeItem.label}
                        </span>
                        <span className="text-[10px] text-zinc-300">{activeItem.sub}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                      SYNC
                    </span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-400 text-[11px]">Real-Time Telemetry:</span>
                    <span className="text-white font-bold">{activeItem.metric}</span>
                  </div>
                </div>
              );
            })()}

            {/* Mobile Module Pill Selector */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest text-center">
                Tap node to inspect domain telemetry
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ORBIT_NODES.map((node, index) => {
                  const isSelected = index === activeNode;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setActiveNode(index)}
                      className={`px-2 py-2 rounded-lg text-[11px] font-mono transition-all text-center border truncate cursor-pointer touch-manipulation active:scale-95 ${
                        isSelected
                          ? "bg-indigo-600/30 border-indigo-400/60 text-white font-bold shadow-[0_0_15px_rgba(99,102,241,0.3)]"
                          : "bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {node.label.split(" ")[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Live Telemetry Stream Bar */}
        <div className="px-4 sm:px-6 py-3 bg-black/60 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-indigo-300 shrink-0">
              {currentTick.id}
            </span>
            <span key={currentTick.id} className="text-zinc-200 truncate lp-pop">
              {currentTick.event}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0 text-[11px]">
            <span className="text-zinc-400">
              Latency: <strong className="text-emerald-400">{currentTick.latency}</strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]">
              <CheckCircle2 className="w-3 h-3" />
              {currentTick.status}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

