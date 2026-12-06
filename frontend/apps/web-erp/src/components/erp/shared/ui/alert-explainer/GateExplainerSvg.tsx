"use client";

import { memo } from "react";
import type { SharedSvgProps } from "./alertExplainerTheme";

export const GateExplainerSvg = memo(function GateExplainerSvg({
  uid,
  palette,
  leftLabel,
  centerLabel,
  rightLabel,
}: SharedSvgProps) {
  return (
    <svg
      viewBox="0 0 420 206"
      className="h-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label={`${leftLabel} to ${rightLabel} via ${centerLabel ?? "policy gate"} diagram`}
    >
      <defs>
        <linearGradient id={`beam-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--muted)" stopOpacity="0.2" />
          <stop offset="100%" stopColor={palette.primary} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* Architectural baseline guide */}
      <line
        x1="44"
        y1="100"
        x2="376"
        y2="100"
        stroke="var(--border)"
        strokeWidth="1"
        strokeDasharray="2 5"
      />

      {/* Track 1: Left node -> Center Gate */}
      <line
        x1="92"
        y1="100"
        x2="172"
        y2="100"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect
        className="m-beam-1"
        x="92"
        y="98.75"
        width="80"
        height="2.5"
        rx="1.25"
        fill={`url(#beam-${uid})`}
      />
      <circle
        className="m-pulse-dot"
        cx="88"
        cy="100"
        r="4"
        fill={palette.primary}
      />

      {/* Track 2: Center Gate -> Right Protected Surface (held dashed) */}
      <line
        x1="248"
        y1="100"
        x2="318"
        y2="100"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      {/* Precision Policy Barrier Tick on Track 2 */}
      <g className="m-barrier-bar">
        <line
          x1="264"
          y1="82"
          x2="264"
          y2="118"
          stroke={palette.primary}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="264" cy="82" r="2.2" fill={palette.primary} />
        <circle cx="264" cy="118" r="2.2" fill={palette.primary} />
      </g>

      {/* LEFT NODE: Account / Role Identity */}
      <g>
        <circle
          className="m-left-halo"
          cx="62"
          cy="100"
          r="26"
          fill="none"
          stroke={palette.primary}
          strokeWidth="1.5"
        />
        <rect
          x="36"
          y="74"
          width="52"
          height="52"
          rx="15"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.25"
        />
        {/* Clean user / identity geometric glyph */}
        <circle cx="62" cy="94" r="6.5" fill="none" stroke="var(--text)" strokeWidth="1.6" />
        <path
          d="M50.5 111.5C52.4 106.5 56.6 104 62 104C67.4 104 71.6 106.5 73.5 111.5"
          fill="none"
          stroke="var(--text)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <text
          x="62"
          y="148"
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="10.5"
          fontWeight="600"
          style={{ fontFamily: "var(--app-font-sans)" }}
        >
          {leftLabel}
        </text>
      </g>

      {/* CENTER NODE: Policy Engine / SoD Gate */}
      <g>
        <circle
          className="m-gate-ripple"
          cx="210"
          cy="100"
          r="38"
          fill="none"
          stroke={palette.primary}
          strokeWidth="1.5"
        />
        <circle
          className="m-gate-orbit motion-safe:animate-[spin_24s_linear_infinite]"
          cx="210"
          cy="100"
          r="46"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="6 6 2 6"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        />
        <g className="m-gate-ring">
          <circle
            cx="210"
            cy="100"
            r="36"
            fill={palette.soft}
            stroke={palette.primary}
            strokeWidth="1.5"
          />
          {/* 4 cardinal calibration ticks */}
          <line x1="210" y1="60" x2="210" y2="66" stroke={palette.primary} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="210" y1="134" x2="210" y2="140" stroke={palette.primary} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="170" y1="100" x2="176" y2="100" stroke={palette.primary} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="244" y1="100" x2="250" y2="100" stroke={palette.primary} strokeWidth="1.5" strokeLinecap="round" />
        </g>

        <g className="m-gate-core">
          <circle
            cx="210"
            cy="100"
            r="23"
            fill="var(--surface)"
            stroke={palette.primary}
            strokeWidth="1.4"
          />
          {/* Precision Shield + Exclamation */}
          <path
            d="M210 86.5L220.5 90.8V98.6C220.5 105.4 216 110.9 210 113.2C204 110.9 199.5 105.4 199.5 98.6V90.8L210 86.5Z"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <line
            x1="210"
            y1="94.5"
            x2="210"
            y2="101.2"
            stroke={palette.primary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="210" cy="105.3" r="1.2" fill={palette.primary} />
        </g>

        <text
          x="210"
          y="165"
          textAnchor="middle"
          fill="var(--text)"
          fontSize="11"
          fontWeight="600"
          style={{ fontFamily: "var(--app-font-sans)" }}
        >
          {centerLabel}
        </text>
      </g>

      {/* RIGHT NODE: Protected ERP Surface */}
      <g className="m-right-frame">
        <rect
          x="320"
          y="68"
          width="66"
          height="64"
          rx="15"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.25"
        />
        {/* Subtle UI wireframe bars */}
        <rect x="331" y="80" width="22" height="4" rx="2" fill="var(--border-strong)" />
        <rect x="331" y="90" width="44" height="3.5" rx="1.75" fill="var(--border)" />
        <rect x="331" y="98" width="34" height="3.5" rx="1.75" fill="var(--border)" />
        <rect x="331" y="106" width="40" height="3.5" rx="1.75" fill="var(--border)" />

        {/* Lock Seal Badge */}
        <g className="m-right-shield">
          <circle
            cx="374"
            cy="120"
            r="12"
            fill="var(--surface)"
            stroke={palette.primary}
            strokeWidth="1.4"
          />
          <rect
            x="369.5"
            y="119"
            width="9"
            height="6.8"
            rx="1.8"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1.4"
          />
          <path
            d="M371.5 119V116.8C371.5 115.4 372.6 114.3 374 114.3C375.4 114.3 376.5 115.4 376.5 116.8V119"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>

        <text
          x="353"
          y="150"
          textAnchor="middle"
          fill="var(--muted)"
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
