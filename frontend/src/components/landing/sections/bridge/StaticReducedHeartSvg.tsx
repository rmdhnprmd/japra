import { bridgeParams } from "../../content/bridgeContent";

const REDUCED_HEART_PATH =
  "M 60 100 C 57 97 10 66 10 34 C 10 15 25 4 40 4 C 50 4 56 10 60 17 C 64 10 70 4 80 4 C 95 4 110 15 110 34 C 110 66 63 97 60 100 Z";

const REDUCED_SCAN_ROWS = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  y: 4 + idx * 4.2,
}));

/** Static purple scanline heart shown exclusively under `prefers-reduced-motion: reduce`. */
export function StaticReducedHeartSvg() {
  return (
    <div aria-hidden="true" className="bridge-reduced-heart pointer-events-none select-none">
      <svg viewBox="0 0 120 106" className="h-[clamp(6.5rem,16svh,9.5rem)] w-auto">
        <defs>
          <clipPath id="japra-bridge-reduced-heart-clip">
            <path d={REDUCED_HEART_PATH} />
          </clipPath>
          <linearGradient id="japra-bridge-reduced-heart-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={bridgeParams.heartColorHighlight} />
            <stop offset="55%" stopColor={bridgeParams.heartColorBase} />
            <stop offset="100%" stopColor={bridgeParams.heartColorShadow} />
          </linearGradient>
        </defs>
        <path d={REDUCED_HEART_PATH} fill="url(#japra-bridge-reduced-heart-grad)" />
        <g clipPath="url(#japra-bridge-reduced-heart-clip)">
          {REDUCED_SCAN_ROWS.map((row) => (
            <line
              key={row.id}
              x1="6"
              y1={row.y}
              x2="114"
              y2={row.y}
              stroke={bridgeParams.heartGlowColor}
              strokeOpacity={row.id % 2 === 0 ? 0.52 : 0.25}
              strokeWidth={row.id % 2 === 0 ? "1.6" : "0.9"}
            />
          ))}
        </g>
        <path
          d={REDUCED_HEART_PATH}
          fill="none"
          stroke={bridgeParams.heartColorShadow}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

