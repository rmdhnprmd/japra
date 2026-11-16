"use client";

import type { RefObject } from "react";
import { ShieldCheck } from "lucide-react";
import { PixelXMarker } from "../../primitives/BlueprintGrid";
import { LogoMark } from "../../primitives/primitives";

const TELEMETRY_LANES = [
  { id: "POS", delayClass: "" },
  { id: "COGS", delayClass: "preloader-lane-pulse-delay-1" },
  { id: "GL", delayClass: "preloader-lane-pulse-delay-2" },
] as const;

type PreloaderTelemetryCardProps = {
  parityCardRef: RefObject<HTMLDivElement | null>;
  parityTextRef: RefObject<HTMLSpanElement | null>;
  drValRef: RefObject<HTMLSpanElement | null>;
  drBarRef: RefObject<HTMLSpanElement | null>;
  crValRef: RefObject<HTMLSpanElement | null>;
  crBarRef: RefObject<HTMLSpanElement | null>;
  latencyRef: RefObject<HTMLParagraphElement | null>;
};

export function PreloaderTelemetryCard({
  parityCardRef,
  parityTextRef,
  drValRef,
  drBarRef,
  crValRef,
  crBarRef,
  latencyRef,
}: PreloaderTelemetryCardProps) {
  return (
    <div data-preloader-item className="lg:col-span-6">
      <div
        ref={parityCardRef}
        data-preloader-parity="reconciling"
        className="relative mx-auto w-full max-w-[34rem] pt-2 pr-2 lg:mx-0 lg:max-w-none lg:pt-2.5 lg:pr-2.5"
      >
        {/* Stacked ledger sheet depth */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 translate-x-2 -translate-y-2 border border-dotted border-[var(--nc-border)] bg-[#16181b]/55 lg:translate-x-2.5 lg:-translate-y-2.5"
        />

        <div className="relative z-10 border border-dotted border-[var(--nc-border)] bg-[#16181b] p-4 sm:p-5">
          <PixelXMarker corner="tl" />
          <PixelXMarker corner="tr" />
          <PixelXMarker corner="bl" />
          <PixelXMarker corner="br" />

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[var(--nc-border)] pb-3">
            <div className="flex items-center gap-2">
              <span
                className="size-1.5 bg-[#d591fe]"
                aria-hidden
              />
              <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#afb8c2] uppercase">
                LEDGER · JNL-BOOT-01
              </span>
            </div>
            <span
              data-parity-pill
              className="font-mono inline-flex items-center gap-1.5 border border-dotted border-[#d591fe]/45 bg-[#121314] px-2.5 py-0.5 text-[11px] font-medium tracking-[0.08em] text-[#d591fe] uppercase transition-colors duration-300"
            >
              <span
                data-parity-icon="reconciling"
                className="size-1.5 rounded-full bg-current"
                aria-hidden
              />
              <span
                data-parity-icon="balanced"
                className="items-center"
                aria-hidden
              >
                <ShieldCheck className="size-3" />
              </span>
              <span ref={parityTextRef}>RECONCILING</span>
            </span>
          </div>

          {/* Dual Debit / Credit parity convergence meters */}
          <div className="mt-3.5 space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono tracking-[0.06em] text-[#afb8c2] uppercase">
                  DR · ASSETS &amp; COGS
                </span>
                <span
                  ref={drValRef}
                  className="font-mono font-semibold text-[#f8fcfd] tabular"
                >
                  00.00
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden bg-[#121314]">
                <span
                  ref={drBarRef}
                  className="block size-full origin-left scale-x-0 bg-[#d591fe]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono tracking-[0.06em] text-[#afb8c2] uppercase">
                  CR · EQUITY &amp; REV
                </span>
                <span
                  ref={crValRef}
                  className="font-mono font-semibold text-[#f8fcfd] tabular"
                >
                  00.00
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden bg-[#121314]">
                <span
                  ref={crBarRef}
                  data-cr-bar
                  className="block size-full origin-left scale-x-0 bg-[#d591fe]/60 transition-colors duration-300"
                />
              </div>
            </div>
          </div>

          {/* 3-lane processor diagram */}
          <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-3 border-t border-dotted border-[var(--nc-border)] pt-3.5 sm:gap-4">
            <div className="space-y-1.5">
              {TELEMETRY_LANES.map((lane) => (
                <div key={lane.id} className="flex items-center gap-2">
                  <span className="font-mono w-11 shrink-0 border border-dotted border-[var(--nc-border)] bg-[#121314] px-1.5 py-0.5 text-center text-[10px] text-[#afb8c2]">
                    {lane.id}
                  </span>
                  <div className="relative h-[2px] flex-1 overflow-hidden bg-[#26292e]">
                    <span
                      className={`preloader-lane-pulse absolute inset-y-0 left-0 w-1/2 bg-[#d591fe] ${lane.delayClass}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2.5 border border-dotted border-[var(--nc-border)] bg-[#121314] px-3 py-2">
              <LogoMark className="size-7 shrink-0 rounded-[4px]" />
              <div className="min-w-0">
                <p className="font-display text-[11px] font-semibold tracking-[0.12em] text-[#f8fcfd] uppercase">
                  CORE GL
                </p>
                <p
                  ref={latencyRef}
                  className="font-mono text-[10px] text-[#d591fe] tabular"
                >
                  -- MS · INIT
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

