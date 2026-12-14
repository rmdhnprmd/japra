/**
 * Melon Studio-style 3-Tier Page Transition constants, types, and timings.
 * Option A Palette: Nebula Lavender (#d591fe) + Plasma Peach (#fdba74) + Incandescent White (#f8fcfd)
 * cooling into Deep Ultraviolet (#481d6e) and Obsidian Black (#121314).
 */

export type PtxMode = "burn" | "grain" | "fade";

export type PtxOrigin = {
  /** Normalized horizontal click coordinate (0..1) */
  x: number;
  /** Normalized vertical click coordinate (0..1) */
  y: number;
  /** Timestamp (performance.now()) when pointerdown occurred */
  t: number;
};

export type PtxScalarField = {
  /** Viewport width when computed */
  w: number;
  /** Viewport height when computed */
  h: number;
  /** Grid columns (ceil(w / 8) + 3) */
  gx: number;
  /** Grid rows (ceil(h / 8) + 3) */
  gy: number;
  /** Cell size in CSS pixels (8) */
  cell: number;
  /** Minimum distance value in field */
  min: number;
  /** Maximum distance value in field */
  max: number;
  /** Normalized origin used for computation */
  originX: number;
  originY: number;
  /** Raw scalar values (length = gx * gy) */
  field: Float32Array;
  /** 16-bit RG packed texture data (length = gx * gy * 4, RGBA) */
  packedRgba: Uint8Array;
};

/** Exact Melon Studio timings & shader parameters (module 15852 / 82035) */
export const PTX_CONFIG = {
  /** Grid cell size in px for 2D scalar field & Marching Squares */
  cell: 8,
  /** Maximum valid age (ms) for a captured pointerdown origin before falling back to center */
  originMaxAgeMs: 2500,
  /** WebGL canvas caps to guarantee 60fps on high-DPR mobile & Retina displays */
  dprMax: 1.5,
  pxMax: 2_903_040,

  /** Tier 1 ("burn" — View Transitions API + Marching Squares + WebGL rim) */
  burn: {
    durationSec: 1.1,
    ease: "sine.inOut",
    /** Destination reveal & Liquid/Ink H1 condensation triggers at 55% (0.605s) */
    revealRatio: 0.55,
    band: 0.035,
    spray: 0.06,
    warp: 0.34,
    core: 0.014,
  },

  /** Tier 2 ("grain" — 2-phase WebGL cover & uncover fallback) */
  grain: {
    coverDurationSec: 0.66,
    coverEase: "power2.inOut",
    coolStartSec: 0.42,
    coolDurationSec: 0.24,
    coolEase: "power1.in",
    uncoverDurationSec: 0.85,
    uncoverEase: "power1.inOut",
    heatUpDurationSec: 0.1,
    heatUpEase: "power2.out",
    uncoverStartSec: 0.04,
    /** Destination reveal triggers 0.36s into uncover */
    revealAtSec: 0.36,
    band: 0.055,
    spray: 0.08,
    core: 0.016,
  },

  /** Tier 3 ("fade" — Reduced motion / no-WebGL fallback) */
  fade: {
    inDurationMs: 350,
    outDurationMs: 450,
  },

  /** Destination reveal & Liquid/Ink H1 condensation */
  reveal: {
    liquidDurationSec: 1.3,
    liquidEase: "sine.out",
    ruleDurationDesktopSec: 1.7,
    ruleDurationMobileSec: 1.2,
    linesDurationSec: 1.0,
    linesStaggerDesktopSec: 0.11,
    linesStaggerMobileSec: 0.09,
    blocksDurationSec: 0.9,
    blocksStaggerSec: 0.08,
  },
} as const;

/** Routes participating in the Melon Studio transition system */
export const PTX_ELIGIBLE_ROUTES = new Set(["/", "/about", "/pricing", "/login", "/signup"]);

export function isPtxEligibleRoute(pathname: string): boolean {
  return (
    PTX_ELIGIBLE_ROUTES.has(pathname) ||
    pathname === "/docs" ||
    pathname.startsWith("/docs/")
  );
}

