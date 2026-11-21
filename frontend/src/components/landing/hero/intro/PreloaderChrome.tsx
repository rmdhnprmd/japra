"use client";

import type { CSSProperties, RefObject } from "react";

const DEFAULT_HUD_VARS = {
  "--intro-hud-ink": "#181d26",
  "--intro-hud-muted": "rgba(24, 29, 38, 0.62)",
} as CSSProperties;

const COUNTER_WRAP_STYLE: CSSProperties = {
  top: "calc(48svh + clamp(120px, 17vmin, 185px) + 18px)",
  transform: "translate3d(-50%, 0, 0)",
};

const HUD_INK_STYLE: CSSProperties = { color: "var(--intro-hud-ink)" };
const HUD_MUTED_STYLE: CSSProperties = { color: "var(--intro-hud-muted)" };

export function PreloaderHud({
  hudWrapRef,
  counterWrapRef,
  counterRef,
}: {
  hudWrapRef: RefObject<HTMLDivElement | null>;
  counterWrapRef: RefObject<HTMLDivElement | null>;
  counterRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <div
      ref={hudWrapRef}
      style={DEFAULT_HUD_VARS}
      className="pointer-events-none fixed inset-0 z-[92] select-none"
    >
      {/* Centered loopsii-style tabular counter anchored cleanly beneath the crosshair square */}
      <div
        ref={counterWrapRef}
        className="absolute left-1/2 whitespace-nowrap text-center"
        style={COUNTER_WRAP_STYLE}
      >
        <div className="flex items-baseline justify-center gap-1.5">
          <span
            ref={counterRef}
            className="inline-block min-w-[3.1ch] font-display tabular-nums text-[clamp(1.75rem,3.6vw,2.75rem)] leading-none font-semibold italic tracking-[-0.04em]"
            style={HUD_INK_STYLE}
          >
            000
          </span>
          <span
            className="font-mono text-xs font-medium tracking-[0.1em]"
            style={HUD_MUTED_STYLE}
          >
            %
          </span>
        </div>
        <p
          className="mt-1 font-mono text-[10px] tracking-[0.18em] uppercase"
          style={HUD_MUTED_STYLE}
        >
          MORPHING LEDGER MATRIX
        </p>
      </div>
    </div>
  );
}
