"use client";

import { memo } from "react";
import type { SharedSvgProps } from "./alertExplainerTheme";

const ACTIVE_MODULE_TILES = [
  { x: 98, y: 34, label: "Core" },
  { x: 98, y: 106, label: "Ledger" },
  { x: 204, y: 106, label: "Stock" },
] as const;

export const ModuleExplainerSvg = memo(function ModuleExplainerSvg({
  palette,
  leftLabel,
  rightLabel,
}: SharedSvgProps) {
  return (
    <svg
      viewBox="0 0 420 206"
      className="h-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label="ERP module activation matrix diagram"
    >
      {/* Active Module Tiles (3 of 4) */}
      {ACTIVE_MODULE_TILES.map((tile) => (
        <g key={tile.label}>
          <rect
            x={tile.x}
            y={tile.y}
            width="92"
            height="58"
            rx="14"
            fill="var(--surface)"
            stroke="var(--border-strong)"
            strokeWidth="1.2"
          />
          <circle
            className="m-mod-active-dot"
            cx={tile.x + 18}
            cy={tile.y + 20}
            r="4"
            fill="var(--positive)"
          />
          <rect
            x={tile.x + 28}
            y={tile.y + 17.5}
            width="42"
            height="5"
            rx="2.5"
            fill="var(--border-strong)"
          />
          <rect
            x={tile.x + 14}
            y={tile.y + 36}
            width="60"
            height="4"
            rx="2"
            fill="var(--border)"
          />
        </g>
      ))}

      {/* Sweeping scanner line across active modules */}
      <rect
        className="m-mod-scan"
        x="140"
        y="28"
        width="18"
        height="142"
        rx="9"
        fill={palette.primary}
        opacity="0.14"
      />

      {/* Inactive Required Module Slot (Top Right) */}
      <g className="m-mod-target">
        <rect
          className="m-mod-target-ring"
          x="204"
          y="34"
          width="92"
          height="58"
          rx="14"
          fill="none"
          stroke={palette.primary}
          strokeWidth="1.5"
        />
        <rect
          x="204"
          y="34"
          width="92"
          height="58"
          rx="14"
          fill={palette.soft}
          stroke={palette.primary}
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <g className="m-mod-plus">
          <circle
            cx="250"
            cy="63"
            r="13"
            fill="var(--surface)"
            stroke={palette.primary}
            strokeWidth="1.4"
          />
          <line
            x1="250"
            y1="57.5"
            x2="250"
            y2="68.5"
            stroke={palette.primary}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <line
            x1="244.5"
            y1="63"
            x2="255.5"
            y2="63"
            stroke={palette.primary}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </g>
      </g>

      {/* Bottom Legend */}
      <g>
        <circle cx="152" cy="186" r="3.5" fill="var(--positive)" />
        <text
          x="162"
          y="189.5"
          fill="var(--muted)"
          fontSize="10.5"
          fontWeight="600"
          style={{ fontFamily: "var(--app-font-sans)" }}
        >
          {leftLabel}
        </text>
        <circle cx="228" cy="186" r="3.5" fill={palette.primary} />
        <text
          x="238"
          y="189.5"
          fill="var(--text)"
          fontSize="10.5"
          fontWeight="600"
          style={{ fontFamily: "var(--app-font-sans)" }}
        >
          {rightLabel}
        </text>
      </g>
    </svg>
  );
});
