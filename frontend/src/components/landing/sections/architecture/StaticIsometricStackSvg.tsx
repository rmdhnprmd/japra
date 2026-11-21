const LABELS = ["L01 EDGE", "L02 24-SOD", "L03 ACID", "L04 BI"] as const;

/** Static isometric SVG fallback for SSR, non-WebGL, or reduced-motion browsers. */
export function StaticIsometricStackSvg({
  activeStep,
  onSelectStep,
}: {
  activeStep: number;
  onSelectStep?: (idx: number) => void;
}) {
  return (
    <svg
      viewBox="0 0 380 370"
      role="img"
      aria-label="4-layer isometric architecture stack"
      className="mx-auto h-auto w-full max-w-[25rem] select-none"
    >
      {/* Blueprint alignment rails */}
      <g stroke="rgba(18,19,20,0.22)" strokeDasharray="3 5" strokeWidth="1">
        <line x1="62" y1="68" x2="62" y2="300" />
        <line x1="318" y1="68" x2="318" y2="300" />
        <line x1="190" y1="36" x2="190" y2="338" />
      </g>

      {[3, 2, 1, 0].map((idx) => {
        const isActive = idx === activeStep;
        const offset = idx === activeStep ? -8 : idx < activeStep ? -14 : 10;
        const yBase = 48 + idx * 60 + offset;
        const topFill = isActive ? "#2a1b3d" : "#181b22";
        const sideLeft = isActive ? "#7c3aed" : "#111318";
        const sideRight = isActive ? "#a855f7" : "#222732";
        const stroke = isActive ? "#e9c4ff" : "rgba(175,184,194,0.42)";
        const accent = isActive ? "#d591fe" : "#6f7a8a";

        return (
          <g
            key={idx}
            onClick={() => onSelectStep?.(idx)}
            className="cursor-pointer transition-transform duration-300"
          >
            {/* Top diamond face */}
            <polygon
              points={`190,${yBase} 318,${yBase + 54} 190,${yBase + 108} 62,${yBase + 54}`}
              fill={topFill}
              stroke={stroke}
              strokeWidth={isActive ? "1.6" : "1.1"}
            />
            {/* Inner recessed schematic diamond */}
            <polygon
              points={`190,${yBase + 14} 288,${yBase + 54} 190,${yBase + 94} 92,${yBase + 54}`}
              fill="none"
              stroke={accent}
              strokeOpacity={isActive ? "0.7" : "0.35"}
              strokeWidth="1"
            />
            {/* Layer 3D glyph cue */}
            {idx === 0 && (
              <polygon
                points={`162,${yBase + 38} 206,${yBase + 26} 214,${yBase + 56} 170,${yBase + 68}`}
                fill={accent}
                fillOpacity={isActive ? "0.85" : "0.45"}
              />
            )}
            {idx === 1 && (
              <ellipse
                cx="190"
                cy={yBase + 54}
                rx="38"
                ry="16"
                fill="none"
                stroke={accent}
                strokeWidth="2.5"
              />
            )}
            {idx === 2 && (
              <g fill={accent} fillOpacity={isActive ? "0.9" : "0.5"}>
                <rect x="150" y={yBase + 38} width="18" height="22" rx="4" />
                <rect x="180" y={yBase + 32} width="18" height="26" rx="4" />
                <rect x="210" y={yBase + 42} width="18" height="18" rx="4" />
              </g>
            )}
            {idx === 3 && (
              <g fill={accent} fillOpacity={isActive ? "0.92" : "0.52"}>
                <rect x="148" y={yBase + 54} width="12" height="16" />
                <rect x="168" y={yBase + 44} width="12" height="26" />
                <rect x="188" y={yBase + 36} width="12" height="34" />
                <rect x="208" y={yBase + 28} width="12" height="42" />
              </g>
            )}
            {/* Left thickness face */}
            <polygon
              points={`62,${yBase + 54} 190,${yBase + 108} 190,${yBase + 123} 62,${yBase + 69}`}
              fill={sideLeft}
            />
            {/* Right thickness face */}
            <polygon
              points={`318,${yBase + 54} 190,${yBase + 108} 190,${yBase + 123} 318,${yBase + 69}`}
              fill={sideRight}
            />
            <text
              x="324"
              y={yBase + 58}
              fontSize="8.5"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
              fill={isActive ? "#121314" : "rgba(18,19,20,0.48)"}
              fontWeight={isActive ? "700" : "500"}
            >
              {LABELS[idx]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

