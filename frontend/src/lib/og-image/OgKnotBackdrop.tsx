import { getHeroKnotLouverLayers } from "./knotProjection";

/**
 * Renders the Hero Section's Obsidian Black (#121314) backdrop, hairline ledger grid,
 * 3D horizontal-louver silver-slate ribbon knot, and radial vignette.
 */
export function OgKnotBackdrop() {
  const layers = getHeroKnotLouverLayers();

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        backgroundColor: "#121314",
        backgroundImage:
          "linear-gradient(to right, rgba(175, 184, 194, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(175, 184, 194, 0.05) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
      }}
    >
      <svg
        width={1200}
        height={630}
        viewBox="0 0 1200 630"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "1200px",
          height: "630px",
        }}
      >
        <defs>
          <radialGradient id="og-hero-vignette" cx="50%" cy="48%" r="62%">
            <stop offset="38%" stopColor="#121314" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#121314" stopOpacity="0.94" />
          </radialGradient>
        </defs>
        <g opacity="0.92">
          {layers.map((layer) => (
            <path key={layer.color} d={layer.d} fill={layer.color} />
          ))}
        </g>
        <rect x="0" y="0" width="1200" height="630" fill="url(#og-hero-vignette)" />
      </svg>
    </div>
  );
}
