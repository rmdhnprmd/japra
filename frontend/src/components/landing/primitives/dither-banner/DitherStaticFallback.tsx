import type { DitherBannerVariant } from "./dither.types";

/** Static SVG fallback for reduced-motion or initial zero-JS paint. */
export function DitherStaticFallback({ variant }: { variant: DitherBannerVariant }) {
  return (
    <svg
      viewBox="0 0 840 240"
      aria-hidden="true"
      className="h-full w-full text-[var(--nc-fg)] opacity-65"
    >
      <defs>
        <pattern
          id={`dither-${variant}`}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <rect
            x="2"
            y="2"
            width="1.5"
            height="1.5"
            fill="currentColor"
            opacity="0.45"
          />
          <rect
            x="6"
            y="6"
            width="1.5"
            height="1.5"
            fill="currentColor"
            opacity="0.7"
          />
        </pattern>
      </defs>
      <rect
        width="840"
        height="240"
        fill={`url(#dither-${variant})`}
        opacity="0.35"
      />
      {variant === "saturn" ? (
        <>
          <circle
            cx="420"
            cy="120"
            r="64"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeDasharray="2 4"
          />
          <ellipse
            cx="420"
            cy="120"
            rx="156"
            ry="38"
            transform="rotate(-14 420 120)"
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeOpacity="0.35"
          />
          <path
            d="M232,48 A28,28 0 1,0 232,100 A21,25 0 1,1 232,48 Z"
            fill="currentColor"
            fillOpacity="0.32"
          />
          <circle cx="82" cy="96" r="32" fill="currentColor" fillOpacity="0.24" />
          <circle cx="168" cy="154" r="34" fill="currentColor" fillOpacity="0.24" />
          <circle cx="585" cy="172" r="22" fill="currentColor" fillOpacity="0.24" />
          <circle cx="668" cy="108" r="28" fill="currentColor" fillOpacity="0.24" />
          <ellipse
            cx="668"
            cy="108"
            rx="50"
            ry="13"
            transform="rotate(16 668 108)"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeOpacity="0.32"
          />
          <circle cx="776" cy="148" r="30" fill="currentColor" fillOpacity="0.22" />
          <circle cx="310" cy="42" r="3" fill="currentColor" />
          <circle cx="545" cy="40" r="3" fill="currentColor" />
          <circle cx="515" cy="198" r="3" fill="currentColor" />
          <circle cx="112" cy="44" r="2.5" fill="currentColor" />
          <circle cx="728" cy="48" r="3" fill="currentColor" />
        </>
      ) : variant === "polyhedron" ? (
        <polygon
          points="420,28 490,72 518,136 472,202 368,202 322,136 350,72"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeDasharray="2 4"
        />
      ) : variant === "vault" ? (
        <>
          <circle
            cx="420"
            cy="122"
            r="60"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeOpacity="0.6"
          />
          <circle cx="378" cy="80" r="6" fill="currentColor" />
          <path
            d="M236,48 A22,22 0 1,0 236,92 A17,20 0 1,1 236,48 Z"
            fill="currentColor"
            fillOpacity="0.34"
          />
          <circle cx="110" cy="146" r="28" fill="currentColor" fillOpacity="0.24" />
          <circle cx="600" cy="152" r="24" fill="currentColor" fillOpacity="0.26" />
          <ellipse
            cx="600"
            cy="152"
            rx="42"
            ry="11"
            transform="rotate(-16 600 152)"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeOpacity="0.32"
          />
          <circle cx="728" cy="88" r="30" fill="currentColor" fillOpacity="0.24" />
          <circle cx="315" cy="40" r="3" fill="currentColor" />
          <circle cx="525" cy="42" r="3" fill="currentColor" />
        </>
      ) : (
        <>
          <circle
            cx="148"
            cy="120"
            r="76"
            fill="currentColor"
            fillOpacity="0.34"
            stroke="currentColor"
            strokeDasharray="3 5"
          />
          <circle
            cx="148"
            cy="120"
            r="165"
            fill="none"
            stroke="currentColor"
            strokeDasharray="2 6"
            strokeOpacity="0.28"
          />
          <circle
            cx="148"
            cy="120"
            r="305"
            fill="none"
            stroke="currentColor"
            strokeDasharray="2 6"
            strokeOpacity="0.28"
          />
          <circle
            cx="148"
            cy="120"
            r="460"
            fill="none"
            stroke="currentColor"
            strokeDasharray="2 6"
            strokeOpacity="0.24"
          />
          <circle cx="305" cy="78" r="16" fill="currentColor" fillOpacity="0.28" />
          <circle cx="420" cy="162" r="26" fill="currentColor" fillOpacity="0.26" />
          <circle cx="565" cy="96" r="32" fill="currentColor" fillOpacity="0.26" />
          <ellipse
            cx="565"
            cy="96"
            rx="56"
            ry="14"
            transform="rotate(-16 565 96)"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeOpacity="0.32"
          />
          <circle cx="710" cy="154" r="24" fill="currentColor" fillOpacity="0.24" />
          <circle cx="350" cy="36" r="3" fill="currentColor" />
          <circle cx="645" cy="42" r="3" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

