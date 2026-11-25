/**
 * Static isometric Space-Grey MacBook Pro 16" fallback (with speaker grilles, recessed black keyboard well,
 * and large Force Touch trackpad) rendered while WebGL lazy-loads or when `prefers-reduced-motion: reduce` is active.
 */
export function StaticMacbookSvg() {
  return (
    <svg
      viewBox="0 0 280 200"
      aria-hidden="true"
      className="h-full w-full max-w-[17rem] select-none"
    >
      <defs>
        <linearGradient id="mb-screen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#161820" />
          <stop offset="100%" stopColor="#0d0f13" />
        </linearGradient>
        <linearGradient id="mb-space-grey" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7a8088" />
          <stop offset="100%" stopColor="#565b63" />
        </linearGradient>
      </defs>

      {/* Display Lid Assembly (Space Grey) */}
      <polygon
        points="58,34 202,20 212,118 68,132"
        fill="url(#mb-screen)"
        stroke="#9aa1ab"
        strokeOpacity="0.8"
        strokeWidth="2"
      />
      {/* Top Telemetry Bar */}
      <polygon
        points="63,39 197,26 198,36 64,49"
        fill="#1e2029"
      />
      {/* 4 Unified Stack Dashboard Cards inside screen */}
      <polygon
        points="66,54 128,48 131,82 69,88"
        fill="#1c1f28"
        stroke="#d591fe"
        strokeOpacity="0.65"
        strokeWidth="1"
      />
      <polygon
        points="135,47 196,41 199,75 138,81"
        fill="#1c1f28"
        stroke="#afb8c2"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      <polygon
        points="70,93 132,87 135,120 73,126"
        fill="#1c1f28"
        stroke="#34d399"
        strokeOpacity="0.6"
        strokeWidth="1"
      />
      <polygon
        points="139,86 200,80 203,113 142,119"
        fill="#1c1f28"
        stroke="#d591fe"
        strokeOpacity="0.65"
        strokeWidth="1"
      />

      {/* Unibody Base Deck (Space Grey Aluminum) */}
      <polygon
        points="68,132 212,118 242,154 98,168"
        fill="url(#mb-space-grey)"
        stroke="#b4bcc6"
        strokeOpacity="0.75"
        strokeWidth="1.5"
      />
      {/* Recessed All-Black Keyboard Matrix Well */}
      <polygon
        points="84,135 200,124 214,142 98,153"
        fill="#0b0c0f"
        stroke="#2a2d34"
        strokeOpacity="0.9"
        strokeWidth="1"
      />
      {/* Large Centered Force Touch Trackpad (spanning wide under keyboard well to front lip) */}
      <polygon
        points="118,150 184,144 196,159 130,165"
        fill="#5d626a"
        stroke="#2b2e35"
        strokeOpacity="0.85"
        strokeWidth="0.9"
      />
    </svg>
  );
}
