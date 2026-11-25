import type { CSSProperties } from "react";
import { BlueprintCell } from "./BlueprintGrid";

const LAVENDER_ZONE_VARS = {
  "--nc-bg": "#d591fe",
  "--nc-fg": "#121314",
  "--nc-strong": "#121314",
  "--nc-muted": "#2c1e38",
  "--nc-border": "rgba(18, 19, 20, 0.26)",
  "--nc-crosshair": "rgba(18, 19, 20, 0.72)",
} as CSSProperties;

/** Precomputed 40 horizontal halftone scanline bars shaped as a 3D isometric ledger cube profile. */
const SCANLINE_ROWS = Array.from({ length: 40 }, (_, i) => {
  const t = i / 39; // 0 top .. 1 bottom
  const halfSpan =
    t < 0.28
      ? 36 + (t / 0.28) * 116
      : t < 0.72
        ? 152 - ((t - 0.28) / 0.44) * 18
        : 134 - ((t - 0.72) / 0.28) * 102;
  const wave = Math.sin(i * 0.65) * 6;
  const x = Math.round(190 - halfSpan + wave * 0.4);
  const width = Math.max(24, Math.round(halfSpan * 2));
  const y = 26 + i * 6.2;
  const strokeH = t > 0.25 && t < 0.78 ? 2.6 : 1.7;
  const opacity = 0.22 + (1 - Math.abs(t - 0.5) * 1.4) * 0.55;
  return { i, x, y, width, strokeH, opacity };
});

function ScanlineLedgerReliefSvg() {
  return (
    <svg
      viewBox="0 0 380 296"
      aria-hidden="true"
      className="pointer-events-none mx-auto h-auto w-[min(78%,26rem)] select-none"
    >
      <defs>
        <radialGradient id="lavender-core-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#9333ea" stopOpacity="0.48" />
          <stop offset="65%" stopColor="#a855f7" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#d591fe" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="190" cy="148" rx="164" ry="126" fill="url(#lavender-core-glow)" />

      {SCANLINE_ROWS.map((row) => (
        <rect
          key={row.i}
          x={row.x}
          y={row.y}
          width={row.width}
          height={row.strokeH}
          rx="1"
          fill="#6b21a8"
          fillOpacity={row.opacity.toFixed(2)}
        />
      ))}
    </svg>
  );
}

/**
 * Full-width Nebula Lavender scanline interlude transitioning from Modules into Architecture.
 */
export function BlueprintLavenderInterlude() {
  return (
    <div
      style={LAVENDER_ZONE_VARS}
      className="relative bg-[#d591fe] py-8 text-[#121314] sm:py-12 lg:py-16"
    >
      <div className="bp-container">
        <BlueprintCell
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          className="relative flex min-h-[26rem] items-center justify-center px-4 py-14 sm:min-h-[34rem] sm:px-8 lg:min-h-[38rem]"
        >
          {/* Central 3D horizontal-scanline relief */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            <ScanlineLedgerReliefSvg />
          </div>

          {/* 3-part horizontal typography lockup */}
          <div className="relative z-10 grid w-full items-center gap-6 text-center md:grid-cols-[1fr_auto_1fr] md:gap-8">
            <p className="font-mono text-xs tracking-[0.04em] md:text-left">
              Multi-branch operations
            </p>
            <p className="font-display text-[clamp(2.25rem,5.5vw,4.75rem)] leading-[0.95] font-semibold tracking-[-0.03em] uppercase">
              WE ENGINEERED IT
            </p>
            <p className="font-mono text-xs tracking-[0.04em] md:text-right">
              needed one ledger.
            </p>
          </div>
        </BlueprintCell>
      </div>
    </div>
  );
}

