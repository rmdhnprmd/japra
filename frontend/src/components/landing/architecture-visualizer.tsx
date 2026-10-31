"use client";

import * as React from "react";
import {
  Globe,
  ShieldCheck,
  Cpu,
  Database,
  Lock,
  Layers,
  CheckCircle2,
  Server,
} from "lucide-react";

const ARCH_LAYERS = [
  {
    tier: "TIER 01 • EDGE & CLIENT MESH",
    title: "High-Density Progressive Web App & POS Edge",
    desc: "Sub-second Next.js 16 App Router interface with local optimistic state, hardware barcode scanner hooks, and deterministic idempotency keys.",
    badges: ["TLS 1.3 Edge", "Optimistic UI", "Offline Queue Ready"],
    icon: Globe,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    tier: "TIER 02 • ZERO-TRUST API GATEWAY",
    title: "Multi-Tenant Context & RBAC Policy Engine",
    desc: "Every request is cryptographically scoped to a Tenant ID and Branch ID. Granular Role-Based Access Control enforces separation of duties between cashiers, auditors, and executives.",
    badges: ["JWT + HMAC Signing", "Branch-Scoped RBAC", "Rate Limiting"],
    icon: Lock,
    color: "text-indigo-400 border-indigo-500/30 bg-indigo-500/10",
  },
  {
    tier: "TIER 03 • DOMAIN TRANSACTION CORE",
    title: "ACID Double-Entry Ledger & Inventory Kernel",
    desc: "Serialized transactional workflows guarantee that POS sales, warehouse stock movements, and general ledger journal entries commit atomically—or roll back together.",
    badges: ["Strict DR = CR", "FIFO / Moving Avg", "Idempotent Commits"],
    icon: Cpu,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
  },
  {
    tier: "TIER 04 • ISOLATED DATA PERSISTENCE",
    title: "Row-Level Security (RLS) & Immutable Audit Vault",
    desc: "Tenant data is strictly partitioned at the database engine level with automated point-in-time recovery, encrypted snapshots, and tamper-evident audit logs.",
    badges: ["PostgreSQL RLS", "AES-256 at Rest", "Immutable Audit Log"],
    icon: Database,
    color: "text-rose-400 border-rose-500/30 bg-rose-500/10",
  },
];

const TENANT_SANDBOXES = [
  {
    code: "TENANT_A",
    name: "PT Nusantara Retail Group",
    branches: "18 Branches",
    ops: "1,420 tx/min",
    rls: "SCHEMA_HASH_91A",
    accent: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300",
  },
  {
    code: "TENANT_B",
    name: "Kopi Krakatau Roastery Co.",
    branches: "9 Branches",
    ops: "840 tx/min",
    rls: "SCHEMA_HASH_44C",
    accent: "border-indigo-500/30 bg-indigo-500/5 text-indigo-300",
  },
  {
    code: "TENANT_C",
    name: "Sentosa Medical Supply",
    branches: "6 Warehouses",
    ops: "610 tx/min",
    rls: "SCHEMA_HASH_78F",
    accent: "border-amber-500/30 bg-amber-500/5 text-amber-300",
  },
];

export function ArchitectureVisualizer() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: 4-Tier Animated Pipeline */}
      <div className="lg:col-span-7 space-y-4 relative">
        {ARCH_LAYERS.map((layer, index) => {
          const Icon = layer.icon;
          return (
            <div key={layer.tier} className="relative">
              <div className="rounded-2xl lp-glass p-4 sm:p-6 hover:border-white/25 transition-all">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${layer.color}`}
                    >
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block">
                        {layer.tier}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        {layer.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed mt-2">
                  {layer.desc}
                </p>

                <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-3.5 sm:mt-4">
                  {layer.badges.map((b) => (
                    <span
                      key={b}
                      className="text-[10px] sm:text-[11px] font-mono px-2 sm:px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-zinc-200"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </div>

              {/* Animated Connector between layers */}
              {index < ARCH_LAYERS.length - 1 && (
                <div className="flex justify-center my-1">
                  <svg width="24" height="26" viewBox="0 0 24 26" className="overflow-visible">
                    <line
                      x1="12"
                      y1="0"
                      x2="12"
                      y2="26"
                      stroke="rgba(129,140,248,0.65)"
                      strokeWidth="2"
                      className="lp-flow"
                    />
                  </svg>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right: Multi-Tenant Cryptographic Isolation Monitor */}
      <div className="lg:col-span-5 rounded-2xl lp-glass lp-border-glow p-4 sm:p-7 space-y-5 sm:space-y-6 lg:sticky lg:top-24">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 sm:pb-4">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="text-xs font-mono font-bold text-white uppercase tracking-wider truncate">
              MULTI-TENANT ISOLATION MATRIX
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono shrink-0">
            ZERO CROSS-TALK
          </span>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">
          Each enterprise organization operates inside a cryptographically isolated tenant boundary. Even on shared cloud infrastructure, Row-Level Security (RLS) guarantees zero data leakage across tenants.
        </p>

        <div className="space-y-3">
          {TENANT_SANDBOXES.map((t) => (
            <div
              key={t.code}
              className={`p-3.5 sm:p-4 rounded-xl border ${t.accent} space-y-2 transition-transform hover:translate-x-1`}
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold">{t.code}</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-black/40 border border-white/10">
                  {t.rls}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{t.name}</span>
                <span className="text-xs font-mono text-zinc-300">{t.ops}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono pt-1 border-t border-white/10">
                <span>Scope: {t.branches}</span>
                <span className="text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Isolated
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Security Compliance Footer */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-black/50 border border-white/10 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Enterprise Audit & Compliance Ready</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-zinc-300 font-mono">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Immutable GL Logs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Point-in-Time Restore
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Idempotent Webhooks
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> 99.98% Uptime SLA
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

