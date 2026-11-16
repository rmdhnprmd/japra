"use client";

import { memo } from "react";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { HERO_VISUAL } from "../../content/heroVisualContent";
import type { HeroWorkflow } from "../../content/types";
import { LogoMark } from "../../primitives/primitives";

/** Stage 2: Unified Core Engine Pill (fixed width + concentric border pulse). */
export const HeroCorePill = memo(function HeroCorePill({ coreTag }: { coreTag: string }) {
  return (
    <div
      data-cell
      data-hero-cell="1"
      className="hero-stage-cell relative z-10 mx-auto w-full max-w-[15rem] lg:max-w-none"
    >
      <div data-intro="stage-node" className="relative">
        <span
          aria-hidden
          className="hero-motion-anim core-pulse-ring pointer-events-none absolute inset-0 rounded-md border border-dotted border-accent/45"
        />
        <span
          aria-hidden
          className="hero-motion-anim core-pulse-ring core-pulse-ring-delay pointer-events-none absolute inset-0 rounded-lg border border-dotted border-line-strong"
        />

        <div className="relative z-10 rounded-lg border border-dotted border-line-strong bg-[#16181b]/95 p-1.5 shadow-sm">
          <div className="flex items-center gap-3 rounded-md border border-dotted border-line bg-[#121314] px-3.5 py-2.5 sm:py-3">
            <LogoMark className="size-8 shrink-0" />
            <div className="min-w-0 flex-1 text-left">
              <p className="font-display text-xs font-semibold tracking-[0.14em] text-ink uppercase sm:text-[0.8125rem]">
                {HERO_VISUAL.coreName}
              </p>
              <p className="mono-tag truncate text-[10.5px] text-accent">
                {coreTag}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 rotate-90 text-muted lg:rotate-0" aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
});

/** Stage 3: Stacked Ledger & Output Card (locked dimensions across all 5 flows). */
export const LedgerReportCard = memo(function LedgerReportCard({ workflow }: { workflow: HeroWorkflow }) {
  return (
    <div
      data-cell
      data-hero-cell="2"
      className="hero-stage-cell mx-auto w-full max-w-[348px] pt-2.5 pr-2.5 lg:max-w-none lg:pt-3 lg:pr-3"
    >
      <div data-intro="stage-node" className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 translate-x-2.5 -translate-y-2.5 rounded-md border border-dotted border-line bg-[#16181b]/45 lg:translate-x-3 lg:-translate-y-3"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 translate-x-1 -translate-y-1 rounded-md border border-dotted border-line bg-[#16181b]/75 lg:translate-x-1.5 lg:-translate-y-1.5"
        />

        <div className="relative z-10 rounded-md border border-dotted border-line-strong bg-[#16181b]/95 p-4 shadow-sm sm:p-5">
          <div className="flex min-h-6 items-center justify-between gap-2">
            <span className="mono-tag truncate text-[11px] font-medium text-muted">
              {workflow.report.docCode}
            </span>
            <span className="mono-tag shrink-0 whitespace-nowrap rounded-sm border border-dotted border-accent/40 bg-accent-soft px-2 py-0.5 text-[10.5px] text-accent">
              {workflow.report.context}
            </span>
          </div>

          <div className="mt-2.5 flex min-h-7 items-baseline justify-between gap-2">
            <p className="font-display tabular whitespace-nowrap text-lg font-semibold tracking-[-0.02em] text-ink sm:text-xl">
              {workflow.report.metric}
            </p>
            <span className="mono-tag whitespace-nowrap text-[11px] font-medium text-positive">
              {workflow.report.subMetric}
            </span>
          </div>

          {/* Mini chart (kept mounted so bars transition smoothly) + fixed-height summary lines */}
          <div className="mt-3.5 grid grid-cols-[4.5rem_1fr] items-center gap-3 border-t border-dotted border-line pt-3 sm:grid-cols-[5.25rem_1fr] sm:gap-3.5">
            <div aria-hidden className="flex h-12 items-end gap-1.5">
              {workflow.report.bars.map((heightPct, barIdx) => (
                <span
                  key={barIdx}
                  style={{ transform: `scaleY(${(heightPct / 100).toFixed(2)})` }}
                  className={cn(
                    "h-full flex-1 origin-bottom rounded-none transition-transform duration-500 ease-out",
                    barIdx === 3 || barIdx === 5 ? "bg-accent" : "bg-accent/35",
                  )}
                />
              ))}
            </div>
            <ul className="flex min-h-[5.25rem] flex-col justify-center gap-1.5 text-[11.5px] leading-snug text-muted sm:min-h-[4.5rem]">
              {workflow.report.lines.map((line, lineIdx) => (
                <li key={lineIdx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 size-1 shrink-0 bg-accent" aria-hidden />
                  <span className="line-clamp-2">{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-3 flex min-h-8 items-center gap-1.5 rounded-sm border border-dotted border-positive/35 bg-tint-mint px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--tint-ink-mint)]">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
            <span className="mono-tag truncate text-[11px]">{workflow.report.statusBadge}</span>
          </p>
        </div>
      </div>
    </div>
  );
});

