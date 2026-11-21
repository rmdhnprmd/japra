const KNOT_RIBBON_PATH =
  "M 608 140 C 756 142 820 264 786 352 C 760 416 742 520 714 580 C 684 622 652 574 676 490 C 698 416 668 358 584 390 C 510 418 486 498 470 558 C 446 610 404 548 430 456 C 454 374 422 300 458 232 C 492 168 544 138 608 140 Z";

const STATIC_SCAN_LINES = Array.from({ length: 42 }, (_, i) => ({
  id: i,
  y: 128 + i * 11,
}));

/** Hoisted static SVG horizontal-louver knot fallback for SSR and prefers-reduced-motion. */
export const STATIC_LOUVER_KNOT_FALLBACK_SVG = (
  <svg
    viewBox="0 0 1200 720"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
    className="h-full w-full opacity-55 select-none"
  >
    <defs>
      <clipPath id="japra-knot-ribbon-clip">
        <path d={KNOT_RIBBON_PATH} strokeWidth="62" stroke="#fff" />
      </clipPath>
      <linearGradient id="japra-louver-sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.65" />
        <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
      </linearGradient>
    </defs>

    <g clipPath="url(#japra-knot-ribbon-clip)">
      {STATIC_SCAN_LINES.map((line) => (
        <line
          key={line.id}
          x1="340"
          y1={line.y}
          x2="860"
          y2={line.y}
          stroke="url(#japra-louver-sheen)"
          strokeWidth={line.id % 2 === 0 ? "3.2" : "2.2"}
        />
      ))}
    </g>

    <path
      d={KNOT_RIBBON_PATH}
      fill="none"
      stroke="#afb8c2"
      strokeOpacity="0.28"
      strokeWidth="1.5"
    />
  </svg>
);

