"use client";

import { memo } from "react";
import type { SharedSvgProps } from "./alertExplainerTheme";

export const TraceExplainerSvg = memo(function TraceExplainerSvg({
  uid,
  palette,
  leftLabel,
  rightLabel,
}: SharedSvgProps) {
  return (
    <svg
      viewBox="0 0 420 206"
      className="h-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label="Document scope trace diagram"
    >
      <defs>
        <linearGradient id={`trace-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--muted)" stopOpacity="0.3" />
          <stop offset="100%" stopColor={palette.primary} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* Left: Document Wireframe */}
      <g>
        <rect
          x="64"
          y="46"
          width="84"
          height="108"
          rx="14"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.25"
        />
        <rect x="78" y="64" width="34" height="5" rx="2.5" fill={palette.primary} opacity="0.85" />
        <rect className="m-doc-line" x="78" y="80" width="54" height="4" rx="2" fill="var(--border-strong)" />
        <rect className="m-doc-line" x="78" y="92" width="44" height="4" rx="2" fill="var(--border)" />
        <rect className="m-doc-line" x="78" y="104" width="50" height="4" rx="2" fill="var(--border)" />
        <rect className="m-doc-line" x="78" y="116" width="36" height="4" rx="2" fill="var(--border)" />
        <text
          x="106"
          y="174"
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="10.5"
          fontWeight="600"
          style={{ fontFamily: "var(--app-font-sans)" }}
        >
          {leftLabel}
        </text>
      </g>

      {/* Connecting trace path */}
      <line
        x1="156"
        y1="102"
        x2="244"
        y2="102"
        stroke="var(--border)"
        strokeWidth="1.5"
        strokeDasharray="3 4"
      />
      <rect
        className="m-trace-path"
        x="156"
        y="100.9"
        width="88"
        height="2.2"
        rx="1.1"
        fill={`url(#trace-${uid})`}
      />

      {/* Right: Scope Radar Reticle */}
      <g>
        <circle
          cx="294"
          cy="102"
          r="46"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
        />
        <circle
          cx="294"
          cy="102"
          r="30"
          fill="none"
          stroke="var(--border)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <line x1="294" y1="56" x2="294" y2="148" stroke="var(--border)" strokeWidth="1" />
        <line x1="248" y1="102" x2="340" y2="102" stroke="var(--border)" strokeWidth="1" />

        {/* Radar sweep hand */}
        <g className="m-radar-sweep">
          <line
            x1="294"
            y1="102"
            x2="294"
            y2="60"
            stroke={palette.primary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="294" cy="60" r="2.8" fill={palette.primary} />
        </g>

        <circle
          className="m-radar-ping"
          cx="294"
          cy="102"
          r="18"
          fill="none"
          stroke={palette.primary}
          strokeWidth="1.5"
        />

        <g className="m-missing-mark">
          <circle
            cx="294"
            cy="102"
            r="16"
            fill={palette.soft}
            stroke={palette.primary}
            strokeWidth="1.5"
          />
          <line
            x1="289"
            y1="97"
            x2="299"
            y2="107"
            stroke={palette.primary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <line
            x1="299"
            y1="97"
            x2="289"
            y2="107"
            stroke={palette.primary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>

        <text
          x="294"
          y="174"
          textAnchor="middle"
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
