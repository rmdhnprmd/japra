export const TWO_PI = Math.PI * 2;
export const MOBILE_BREAKPOINT_PX = 768;
export const FOV_DEG = 48;
export const HALF_FOV_TAN = Math.tan((FOV_DEG * Math.PI) / 360);

/** Normalized Taubin heart geometry extents relative to centroid (maxY - minY = 1.0). */
export const HEART_TOP_EXTENT_RATIO = 0.505;
export const HEART_BOTTOM_EXTENT_RATIO = 0.505;
export const HEART_HALF_WIDTH_RATIO = 0.52;

/**
 * Settled t=0 ribbon knot bounding-box extents & center compensation after KNOT_BASE_EULER.
 * Offsets align the projected 2D silhouette midpoint to the shared viewport/frame center.
 */
export const KNOT_PROJ_WIDTH_UNITS = 5.64;
export const KNOT_PROJ_HEIGHT_UNITS = 5.4;
export const KNOT_CENTER_COMPENSATION_X = 0.285;
export const KNOT_CENTER_COMPENSATION_Y = -0.05;
/** Compensates slight upward lobe skew of the mean-centered Taubin heart so top/bottom frame gaps match. */
export const HEART_CENTER_COMPENSATION_Y = -0.02;

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  const t = clamp01((x - edge0) / (denom === 0 ? 1e-5 : denom));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function subProgress(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
}

/** Computes the exact compact crosshair square size in CSS px matching `HeroIntroLineOverlay`. */
export function computeIntroSquareSizePx(viewportWidth: number, viewportHeight: number): number {
  return Math.max(240, Math.min(370, Math.min(viewportWidth, viewportHeight) * 0.34));
}

