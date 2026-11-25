const STEP_META = [
  { code: "L01 // EDGE-POS", accent: "#d591fe", secondary: "#34d399" },
  { code: "L02 // 24-SOD GATE", accent: "#d591fe", secondary: "#e9c4ff" },
  { code: "L03 // ACID-VAULT", accent: "#34d399", secondary: "#d591fe" },
  { code: "L04 // EXEC-BI", accent: "#d591fe", secondary: "#34d399" },
] as const;

/**
 * Static single-stage isometric north.cloud Obsidian & Nebula Lavender SVG fallback
 * matching the 4 Kinetic Cyber-Mechanical Monoliths (Arah 1).
 */
export function StaticIsometricStackSvg({
  activeStep,
  onSelectStep,
}: {
  activeStep: number;
  onSelectStep?: (idx: number) => void;
}) {
  const stepIdx = Math.max(0, Math.min(STEP_META.length - 1, activeStep));
  const meta = STEP_META[stepIdx];

  return (
    <svg
      viewBox="0 0 380 340"
      role="img"
      aria-label={`Isometric architecture diorama: ${meta.code}`}
      onClick={() => onSelectStep?.((stepIdx + 1) % STEP_META.length)}
      className="mx-auto h-auto w-full max-w-[26rem] cursor-pointer select-none"
    >
      {/* Blueprint alignment rails & turntable ring */}
      <g stroke="rgba(18,19,20,0.24)" strokeDasharray="3 5" strokeWidth="1">
        <line x1="56" y1="44" x2="56" y2="286" />
        <line x1="324" y1="44" x2="324" y2="286" />
        <line x1="190" y1="24" x2="190" y2="312" />
      </g>
      <ellipse
        cx="190"
        cy="252"
        rx="128"
        ry="52"
        fill="none"
        stroke={meta.accent}
        strokeOpacity="0.38"
        strokeWidth="1.5"
      />

      {/* Single-stage Octagonal Hero Pedestal */}
      <g>
        <polygon
          points="190,148 326,206 190,264 54,206"
          fill="#181b22"
          stroke={meta.accent}
          strokeWidth="1.8"
        />
        <polygon
          points="190,162 296,206 190,250 84,206"
          fill="#121314"
          stroke={meta.secondary}
          strokeOpacity="0.72"
          strokeWidth="1.1"
        />
        <polygon points="54,206 190,264 190,284 54,226" fill="#121314" />
        <polygon points="326,206 190,264 190,284 326,226" fill="#251933" />
      </g>

      {/* Step 0: Holographic Checkout Command Hub */}
      {stepIdx === 0 && (
        <g>
          <polygon
            points="132,126 248,126 258,184 122,184"
            fill="#222732"
            stroke="#f8fcfd"
            strokeWidth="1.6"
          />
          <polygon
            points="142,134 238,134 246,176 134,176"
            fill={meta.accent}
            fillOpacity="0.82"
          />
          <polygon
            points="96,138 128,128 122,182 90,192"
            fill={meta.secondary}
            fillOpacity="0.55"
            stroke="#e9c4ff"
            strokeWidth="1.3"
          />
          <polygon
            points="252,128 284,138 290,192 258,182"
            fill={meta.accent}
            fillOpacity="0.55"
            stroke="#e9c4ff"
            strokeWidth="1.3"
          />
          <ellipse
            cx="190"
            cy="214"
            rx="34"
            ry="14"
            fill="none"
            stroke={meta.secondary}
            strokeWidth="2"
          />
        </g>
      )}

      {/* Step 1: The 24-SoD Astrolabe Vault */}
      {stepIdx === 1 && (
        <g>
          <ellipse
            cx="190"
            cy="154"
            rx="82"
            ry="34"
            fill="none"
            stroke={meta.accent}
            strokeWidth="2.6"
          />
          <ellipse
            cx="190"
            cy="154"
            rx="38"
            ry="68"
            fill="none"
            stroke="#e9c4ff"
            strokeWidth="2.2"
          />
          <ellipse
            cx="190"
            cy="154"
            rx="56"
            ry="24"
            fill="none"
            stroke="#34d399"
            strokeWidth="2"
          />
          <polygon
            points="190,102 220,154 190,206 160,154"
            fill={meta.accent}
            fillOpacity="0.88"
            stroke="#f8fcfd"
            strokeWidth="1.6"
          />
        </g>
      )}

      {/* Step 2: Tri-Core Quantum Ledger Reactor & Double-Helix */}
      {stepIdx === 2 && (
        <g>
          <rect
            x="166"
            y="84"
            width="48"
            height="118"
            rx="10"
            fill="#222732"
            stroke="#f8fcfd"
            strokeWidth="1.6"
          />
          <rect
            x="178"
            y="92"
            width="24"
            height="102"
            rx="6"
            fill={meta.accent}
            fillOpacity="0.82"
          />
          <path
            d="M 122 186 Q 190 156 258 126 Q 190 96 122 76"
            fill="none"
            stroke="#d591fe"
            strokeWidth="3.2"
          />
          <path
            d="M 258 186 Q 190 156 122 126 Q 190 96 258 76"
            fill="none"
            stroke="#34d399"
            strokeWidth="3.2"
          />
        </g>
      )}

      {/* Step 3: Holographic Boardroom Command Globe & Skyline */}
      {stepIdx === 3 && (
        <g>
          <rect x="96" y="156" width="16" height="44" fill="#7c3aed" />
          <rect x="120" y="138" width="16" height="62" fill="#b968ff" />
          <rect x="144" y="122" width="16" height="78" fill="#d591fe" />
          <rect x="220" y="114" width="16" height="86" fill="#d591fe" />
          <rect x="244" y="96" width="16" height="104" fill="#e9c4ff" />
          <rect x="268" y="78" width="16" height="122" fill="#34d399" />
          <circle
            cx="190"
            cy="144"
            r="34"
            fill="#251933"
            fillOpacity="0.72"
            stroke="#f8fcfd"
            strokeWidth="1.8"
          />
          <ellipse
            cx="190"
            cy="144"
            rx="48"
            ry="16"
            fill="none"
            stroke="#34d399"
            strokeWidth="1.8"
          />
        </g>
      )}

      <text
        x="190"
        y="306"
        textAnchor="middle"
        fontSize="10"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fill="#121314"
        fontWeight="700"
      >
        {meta.code}
      </text>
    </svg>
  );
}
